package com.haemalink.backend.service;

import com.haemalink.backend.dto.*;
import com.haemalink.backend.dto.inventory.BloodInventoryRequestDto;
import com.haemalink.backend.dto.inventory.InventoryStatusUpdateDto;
import com.haemalink.backend.dto.inventory.StockAdjustmentDto;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.model.HitlTicket;
import com.haemalink.backend.security.UserPrincipal;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

/**
 * Dispatches verified HITL approval tickets to their corresponding business operations.
 * Enforces strict PII exclusion for sensitive operations like donor reveal.
 */
@Component
public class HitlOperationDispatcher {

    private static final ObjectMapper objectMapper = new ObjectMapper();

    private final HospitalService hospitalService;
    private final BloodInventoryService inventoryService;
    private final BloodRequestService bloodRequestService;
    private final AdminBloodRequestService adminBloodRequestService;
    private final AdminHospitalService adminHospitalService;
    private final AdminDoctorService adminDoctorService;
    private final AdminDonorService adminDonorService;
    private final PlatformSettingsService settingsService;

    public HitlOperationDispatcher(HospitalService hospitalService,
                                   BloodInventoryService inventoryService,
                                   BloodRequestService bloodRequestService,
                                   AdminBloodRequestService adminBloodRequestService,
                                   AdminHospitalService adminHospitalService,
                                   AdminDoctorService adminDoctorService,
                                   AdminDonorService adminDonorService,
                                   PlatformSettingsService settingsService) {
        this.hospitalService = hospitalService;
        this.inventoryService = inventoryService;
        this.bloodRequestService = bloodRequestService;
        this.adminBloodRequestService = adminBloodRequestService;
        this.adminHospitalService = adminHospitalService;
        this.adminDoctorService = adminDoctorService;
        this.adminDonorService = adminDonorService;
        this.settingsService = settingsService;
    }

    /**
     * Executes the business mutation mapped to the specified tool definition.
     *
     * @param definition Tool definition.
     * @param ticket Locked ticket entity.
     * @param principal Authenticated user executing the confirmation.
     * @return Execution result payload (guaranteed sanitized of unmasked PII).
     */
    public Object dispatch(HitlToolDefinition definition, HitlTicket ticket, UserPrincipal principal) {
        Map<String, Object> params = parseParameters(ticket.getCanonicalParametersJson());
        String toolName = definition.toolName();

        return switch (toolName) {
            case "adjust_hospital_stock" -> {
                Hospital hospital = hospitalService.getVerifiedHospitalForUser(principal.getId());
                StockAdjustmentDto dto = new StockAdjustmentDto();
                Number units = (Number) params.get("adjustmentUnits");
                dto.setNewUnits(units != null ? units.intValue() : 0);
                dto.setReason((String) params.get("reason"));
                dto.setOperatorName(principal.getUsername());
                String ref = (String) params.getOrDefault("batchReferenceId", ticket.getTargetId());
                yield inventoryService.adjustStockForHospital(principal.getId(), hospital, ref, dto, principal.getUsername());
            }
            case "create_inventory_batch" -> {
                Hospital hospital = hospitalService.getVerifiedHospitalForUser(principal.getId());
                BloodInventoryRequestDto dto = new BloodInventoryRequestDto();
                dto.setHospitalReferenceId(hospital.getHospitalReferenceId());
                dto.setBloodGroup((String) params.get("bloodGroup"));
                dto.setComponentType((String) params.get("componentType"));
                Number units = (Number) params.get("availableUnits");
                dto.setUnits(units != null ? units.intValue() : 0);
                String colDateStr = (String) params.get("collectionDate");
                if (colDateStr != null) {
                    dto.setCollectionDate(LocalDate.parse(colDateStr));
                }
                String expDateStr = (String) params.get("expiryDate");
                if (expDateStr != null) {
                    dto.setExpiryDate(LocalDate.parse(expDateStr));
                }
                dto.setStorageLocation((String) params.get("notes"));
                dto.setOperatorName(principal.getUsername());
                yield inventoryService.createInventoryForHospital(principal.getId(), hospital, dto, principal.getUsername());
            }
            case "update_inventory_status" -> {
                Hospital hospital = hospitalService.getVerifiedHospitalForUser(principal.getId());
                InventoryStatusUpdateDto dto = new InventoryStatusUpdateDto();
                dto.setStatus((String) params.get("status"));
                dto.setReason((String) params.get("reason"));
                String ref = (String) params.getOrDefault("batchReferenceId", ticket.getTargetId());
                yield inventoryService.updateStatusForHospital(principal.getId(), hospital, ref, dto, principal.getUsername());
            }
            case "discard_inventory_batch" -> {
                Hospital hospital = hospitalService.getVerifiedHospitalForUser(principal.getId());
                InventoryStatusUpdateDto dto = new InventoryStatusUpdateDto();
                dto.setReason((String) params.get("reason"));
                String ref = (String) params.getOrDefault("batchReferenceId", ticket.getTargetId());
                yield inventoryService.discardInventoryForHospital(principal.getId(), hospital, ref, dto, principal.getUsername());
            }
            case "update_hospital_request_status" -> {
                Hospital hospital = hospitalService.getHospitalForUserAllowingPending(principal.getId());
                HospitalRequestStatusUpdateDto dto = new HospitalRequestStatusUpdateDto();
                dto.setStatus((String) params.get("status"));
                dto.setNotes((String) params.get("notes"));
                String ticketId = (String) params.getOrDefault("ticketId", ticket.getTargetId());
                yield bloodRequestService.updateRequestStatusForHospital(principal.getId(), hospital, ticketId, dto, principal.getUsername());
            }
            case "admin_update_request" -> {
                AdminRequestUpdateDto dto = new AdminRequestUpdateDto();
                dto.setStatus((String) params.get("status"));
                dto.setPriority((String) params.get("priority"));
                dto.setNotes((String) params.get("notes"));
                String ticketId = (String) params.getOrDefault("ticketId", ticket.getTargetId());
                yield adminBloodRequestService.updateRequest(ticketId, dto);
            }
            case "admin_review_hospital" -> {
                AdminHospitalReviewDto dto = new AdminHospitalReviewDto();
                String decStr = (String) params.get("decision");
                dto.setDecision(HospitalStatus.valueOf(decStr));
                dto.setNotes((String) params.getOrDefault("reviewerNotes", params.get("notes")));
                dto.setOperatorName(principal.getUsername());
                String ref = (String) params.getOrDefault("hospitalReferenceId", ticket.getTargetId());
                yield adminHospitalService.reviewHospital(ref, dto);
            }
            case "admin_suspend_hospital" -> {
                String ref = (String) params.getOrDefault("hospitalReferenceId", ticket.getTargetId());
                String reason = (String) params.get("reason");
                yield adminHospitalService.suspendHospital(ref, principal.getUsername(), reason);
            }
            case "admin_reinstate_hospital" -> {
                String ref = (String) params.getOrDefault("hospitalReferenceId", ticket.getTargetId());
                String notes = (String) params.getOrDefault("notes", "Reinstated by administrator");
                yield adminHospitalService.reinstateHospital(ref, principal.getUsername(), notes);
            }
            case "admin_verify_doctor" -> {
                String ref = (String) params.getOrDefault("doctorReferenceId", ticket.getTargetId());
                String notes = (String) params.getOrDefault("notes", "Verified credentials and license");
                yield adminDoctorService.verifyDoctor(ref, principal.getUsername(), notes);
            }
            case "admin_suspend_doctor" -> {
                String ref = (String) params.getOrDefault("doctorReferenceId", ticket.getTargetId());
                String reason = (String) params.get("reason");
                yield adminDoctorService.suspendDoctor(ref, principal.getUsername(), reason);
            }
            case "admin_reinstate_doctor" -> {
                String ref = (String) params.getOrDefault("doctorReferenceId", ticket.getTargetId());
                String notes = (String) params.getOrDefault("notes", "Reinstated by administrator");
                yield adminDoctorService.reinstateDoctor(ref, principal.getUsername(), notes);
            }
            case "admin_reveal_donor_contact" -> {
                AdminDonorRevealRequestDto dto = new AdminDonorRevealRequestDto();
                dto.setOperatorName(principal.getUsername());
                dto.setReason((String) params.get("reason"));
                String ref = (String) params.getOrDefault("donorReferenceId", ticket.getTargetId());
                adminDonorService.revealDonorContact(ref, dto);
                // Strict PII Defense: Return sanitized envelope; unmasked contact details are NEVER cached
                Map<String, Object> sanitized = new HashMap<>();
                sanitized.put("revealed", true);
                sanitized.put("piiCached", false);
                sanitized.put("donorReferenceId", ref);
                sanitized.put("message", "Donor contact unmasked. Access audit record logged.");
                yield sanitized;
            }
            case "admin_update_platform_setting" -> {
                PlatformSettingDto dto = new PlatformSettingDto();
                dto.setSettingKey((String) params.getOrDefault("settingKey", ticket.getTargetId()));
                dto.setSettingValue((String) params.get("settingValue"));
                dto.setDescription((String) params.get("description"));
                dto.setOperatorName(principal.getUsername());
                yield settingsService.updateSetting(dto);
            }
            default -> throw new IllegalArgumentException("Unsupported tool name for execution: " + toolName);
        };
    }

    private Map<String, Object> parseParameters(String json) {
        try {
            JsonNode root = objectMapper.readTree(json);
            Map<String, Object> map = new HashMap<>();
            for (Map.Entry<String, JsonNode> entry : root.properties()) {
                JsonNode val = entry.getValue();
                if (val.isTextual()) {
                    map.put(entry.getKey(), val.asText());
                } else if (val.isInt() || val.isLong()) {
                    map.put(entry.getKey(), val.asLong());
                } else if (val.isBoolean()) {
                    map.put(entry.getKey(), val.asBoolean());
                } else if (val.isNull()) {
                    map.put(entry.getKey(), null);
                }
            }
            return map;
        } catch (JacksonException e) {
            throw new IllegalArgumentException("Invalid canonical parameters JSON: " + e.getMessage(), e);
        }
    }
}
