package com.haemalink.backend.service;

import com.haemalink.backend.dto.inventory.*;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.*;
import com.haemalink.backend.repository.BloodInventoryRepository;
import com.haemalink.backend.repository.HospitalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Service managing blood bank inventory batches, clinical component stock,
 * hospital accreditation gates, expiry tracking, and audited stock adjustments.
 */
@Service
public class BloodInventoryService {

    private static final Set<String> VALID_BLOOD_GROUPS = Set.of(
            "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"
    );

    private final BloodInventoryRepository inventoryRepository;
    private final HospitalRepository hospitalRepository;
    private final AdminAuditService auditService;

    public BloodInventoryService(BloodInventoryRepository inventoryRepository,
                                 HospitalRepository hospitalRepository,
                                 AdminAuditService auditService) {
        this.inventoryRepository = inventoryRepository;
        this.hospitalRepository = hospitalRepository;
        this.auditService = auditService;
    }

    /**
     * Validates and normalizes blood group string (e.g. "o+" -> "O+").
     */
    public static String normalizeBloodGroup(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            throw new IllegalArgumentException("Blood group is required.");
        }
        String normalized = raw.trim().toUpperCase();
        if (!VALID_BLOOD_GROUPS.contains(normalized)) {
            throw new IllegalArgumentException("Invalid blood group '" + raw + "'. Accepted values: " + String.join(", ", VALID_BLOOD_GROUPS));
        }
        return normalized;
    }

    /**
     * Creates a new blood inventory batch for an APPROVED hospital.
     */
    @Transactional
    public BloodInventoryResponseDto createInventory(BloodInventoryRequestDto dto, String operatorName) {
        if (dto.getUnits() == null || dto.getUnits() < 0) {
            throw new IllegalArgumentException("Available units cannot be negative.");
        }

        Hospital hospital = hospitalRepository.findByHospitalReferenceId(dto.getHospitalReferenceId())
                .orElseThrow(() -> new ResourceNotFoundException("Hospital not found with reference ID: " + dto.getHospitalReferenceId()));

        // Verification Gate: Only APPROVED hospitals may hold and manage active inventory
        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException(
                    "Only APPROVED hospitals may manage blood bank inventory. Hospital '" + hospital.getHospitalName() +
                    "' currently has status " + hospital.getStatus() + "."
            );
        }

        String bloodGroup = normalizeBloodGroup(dto.getBloodGroup());
        BloodComponentType componentType = BloodComponentType.from(dto.getComponentType());

        LocalDate collectionDate = dto.getCollectionDate() != null ? dto.getCollectionDate() : LocalDate.now();
        if (dto.getExpiryDate() == null) {
            throw new IllegalArgumentException("Expiry date is required.");
        }
        if (dto.getExpiryDate().isBefore(collectionDate)) {
            throw new IllegalArgumentException("Expiry date (" + dto.getExpiryDate() + ") cannot be earlier than collection date (" + collectionDate + ").");
        }

        BloodInventory inventory = new BloodInventory();
        inventory.setHospital(hospital);
        inventory.setBloodGroup(bloodGroup);
        inventory.setComponentType(componentType);
        inventory.setAvailableUnits(dto.getUnits());
        inventory.setCollectionDate(collectionDate);
        inventory.setExpiryDate(dto.getExpiryDate());
        inventory.setStorageLocation(dto.getStorageLocation() != null ? dto.getStorageLocation().trim() : null);

        // Expired units must never be marked as available
        if (inventory.isExpired()) {
            inventory.setStatus(InventoryStatus.EXPIRED);
        } else {
            inventory.setStatus(dto.getUnits() > 0 ? InventoryStatus.AVAILABLE : InventoryStatus.AVAILABLE);
        }

        inventory.setInventoryReferenceId(generateUniqueReferenceId());
        BloodInventory saved = inventoryRepository.save(inventory);

        // Audit Logging
        String actor = (operatorName != null && !operatorName.trim().isEmpty()) ? operatorName.trim() :
                (dto.getOperatorName() != null && !dto.getOperatorName().trim().isEmpty() ? dto.getOperatorName().trim() : "Super Admin");
        auditService.recordAction(
                "INVENTORY_CREATE",
                "INVENTORY",
                saved.getInventoryReferenceId(),
                actor,
                String.format("Created inventory batch %s for hospital %s (%s): %d units of %s %s, expires %s. Storage: %s",
                        saved.getInventoryReferenceId(), hospital.getHospitalName(), hospital.getHospitalReferenceId(),
                        saved.getAvailableUnits(), saved.getBloodGroup(), saved.getComponentType().getDisplayName(),
                        saved.getExpiryDate(), saved.getStorageLocation() != null ? saved.getStorageLocation() : "Default")
        );

        return BloodInventoryResponseDto.fromEntity(saved);
    }

    /**
     * Updates an existing inventory batch metadata.
     */
    @Transactional
    public BloodInventoryResponseDto updateInventory(String referenceId, BloodInventoryRequestDto dto, String operatorName) {
        BloodInventory inventory = getEntityByReference(referenceId);
        Hospital hospital = inventory.getHospital();

        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException(
                    "Hospital '" + hospital.getHospitalName() + "' is " + hospital.getStatus() +
                    ". Inventory cannot be modified unless the facility is APPROVED."
            );
        }

        if (dto.getUnits() != null) {
            if (dto.getUnits() < 0) {
                throw new IllegalArgumentException("Available units cannot be negative.");
            }
            inventory.setAvailableUnits(dto.getUnits());
        }

        if (dto.getBloodGroup() != null) {
            inventory.setBloodGroup(normalizeBloodGroup(dto.getBloodGroup()));
        }
        if (dto.getComponentType() != null) {
            inventory.setComponentType(BloodComponentType.from(dto.getComponentType()));
        }
        if (dto.getCollectionDate() != null) {
            inventory.setCollectionDate(dto.getCollectionDate());
        }
        if (dto.getExpiryDate() != null) {
            if (dto.getExpiryDate().isBefore(inventory.getCollectionDate())) {
                throw new IllegalArgumentException("Expiry date cannot be earlier than collection date.");
            }
            inventory.setExpiryDate(dto.getExpiryDate());
        }
        if (dto.getStorageLocation() != null) {
            inventory.setStorageLocation(dto.getStorageLocation().trim());
        }

        inventory.syncExpiryStatus();
        BloodInventory updated = inventoryRepository.save(inventory);

        String actor = (operatorName != null && !operatorName.trim().isEmpty()) ? operatorName.trim() : "Super Admin";
        auditService.recordAction(
                "INVENTORY_UPDATE",
                "INVENTORY",
                updated.getInventoryReferenceId(),
                actor,
                String.format("Updated inventory batch %s details. Available units: %d, status: %s, expiry: %s",
                        updated.getInventoryReferenceId(), updated.getAvailableUnits(), updated.getStatus(), updated.getExpiryDate())
        );

        return BloodInventoryResponseDto.fromEntity(updated);
    }

    /**
     * Audited stock adjustment for clinical intake, cross-match release, or inventory recount.
     */
    @Transactional
    public BloodInventoryResponseDto adjustStock(String referenceId, StockAdjustmentDto dto, String operatorName) {
        if (dto.getNewUnits() == null || dto.getNewUnits() < 0) {
            throw new IllegalArgumentException("Available units cannot be negative.");
        }
        if (dto.getReason() == null || dto.getReason().trim().isEmpty()) {
            throw new IllegalArgumentException("Reason for stock adjustment is required for clinical audit compliance.");
        }

        BloodInventory inventory = getEntityByReference(referenceId);
        Hospital hospital = inventory.getHospital();

        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException(
                    "Hospital '" + hospital.getHospitalName() + "' is " + hospital.getStatus() +
                    ". Inventory stock adjustments are restricted to APPROVED facilities."
            );
        }

        int previousUnits = inventory.getAvailableUnits() != null ? inventory.getAvailableUnits() : 0;
        int newUnits = dto.getNewUnits();
        int delta = newUnits - previousUnits;

        inventory.setAvailableUnits(newUnits);
        inventory.syncExpiryStatus();
        BloodInventory saved = inventoryRepository.save(inventory);

        String actor = (operatorName != null && !operatorName.trim().isEmpty()) ? operatorName.trim() :
                (dto.getOperatorName() != null && !dto.getOperatorName().trim().isEmpty() ? dto.getOperatorName().trim() : "Super Admin");

        auditService.recordAction(
                "INVENTORY_STOCK_ADJUSTMENT",
                "INVENTORY",
                saved.getInventoryReferenceId(),
                actor,
                String.format("Adjusted stock for batch %s (%s %s) from %d to %d units (delta: %+d). Justification: %s",
                        saved.getInventoryReferenceId(), saved.getBloodGroup(), saved.getComponentType().getDisplayName(),
                        previousUnits, newUnits, delta, dto.getReason().trim())
        );

        return BloodInventoryResponseDto.fromEntity(saved);
    }

    /**
     * Updates batch status with mandatory clinical reason (e.g. AVAILABLE, RESERVED, DISCARDED, TRANSFUSED).
     */
    @Transactional
    public BloodInventoryResponseDto updateStatus(String referenceId, InventoryStatusUpdateDto dto, String operatorName) {
        if (dto.getStatus() == null || dto.getStatus().trim().isEmpty()) {
            throw new IllegalArgumentException("Target inventory status is required.");
        }
        if (dto.getReason() == null || dto.getReason().trim().isEmpty()) {
            throw new IllegalArgumentException("Reason for status transition is required for audit trail.");
        }

        BloodInventory inventory = getEntityByReference(referenceId);
        Hospital hospital = inventory.getHospital();

        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException("Only APPROVED hospitals may manage inventory status.");
        }

        InventoryStatus targetStatus = InventoryStatus.from(dto.getStatus());
        InventoryStatus oldStatus = inventory.getStatus();

        // Expired units cannot be manually forced to AVAILABLE
        if (targetStatus == InventoryStatus.AVAILABLE && inventory.isExpired()) {
            throw new IllegalArgumentException("Batch has expired (" + inventory.getExpiryDate() + ") and cannot be marked as AVAILABLE.");
        }

        inventory.setStatus(targetStatus);
        BloodInventory saved = inventoryRepository.save(inventory);

        String actor = (operatorName != null && !operatorName.trim().isEmpty()) ? operatorName.trim() :
                (dto.getOperatorName() != null && !dto.getOperatorName().trim().isEmpty() ? dto.getOperatorName().trim() : "Super Admin");

        auditService.recordAction(
                "INVENTORY_STATUS_CHANGE",
                "INVENTORY",
                saved.getInventoryReferenceId(),
                actor,
                String.format("Status transition for batch %s (%s %s) from %s to %s. Reason: %s",
                        saved.getInventoryReferenceId(), saved.getBloodGroup(), saved.getComponentType().getDisplayName(),
                        oldStatus, targetStatus, dto.getReason().trim())
        );

        return BloodInventoryResponseDto.fromEntity(saved);
    }

    /**
     * Marks an inventory batch as DISCARDED and sets units to 0.
     */
    @Transactional
    public BloodInventoryResponseDto discardBatch(String referenceId, String reason, String operatorName) {
        if (reason == null || reason.trim().isEmpty()) {
            throw new IllegalArgumentException("Disposal reason is required for clinical biohazard discard audit.");
        }

        BloodInventory inventory = getEntityByReference(referenceId);
        int discardedUnits = inventory.getAvailableUnits() != null ? inventory.getAvailableUnits() : 0;
        inventory.setAvailableUnits(0);
        inventory.setStatus(InventoryStatus.DISCARDED);
        BloodInventory saved = inventoryRepository.save(inventory);

        String actor = (operatorName != null && !operatorName.trim().isEmpty()) ? operatorName.trim() : "Super Admin";
        auditService.recordAction(
                "INVENTORY_DISCARD",
                "INVENTORY",
                saved.getInventoryReferenceId(),
                actor,
                String.format("Discarded batch %s: %d units of %s %s destroyed. Reason: %s",
                        saved.getInventoryReferenceId(), discardedUnits, saved.getBloodGroup(),
                        saved.getComponentType().getDisplayName(), reason.trim())
        );

        return BloodInventoryResponseDto.fromEntity(saved);
    }

    /**
     * Retrieves single inventory record by reference ID.
     */
    @Transactional
    public BloodInventoryResponseDto getInventoryByReference(String referenceId) {
        BloodInventory inventory = getEntityByReference(referenceId);
        inventory.syncExpiryStatus();
        return BloodInventoryResponseDto.fromEntity(inventory);
    }

    /**
     * Filterable listing for admin inventory management.
     */
    @Transactional
    public List<BloodInventoryResponseDto> listInventory(String hospitalRef, String bloodGroup,
                                                         String componentType, String status,
                                                         Boolean expiringSoon, Integer expiringWithinDays) {
        syncPastExpiryBatches();

        List<BloodInventory> all = inventoryRepository.findAll();
        LocalDate today = LocalDate.now();
        int days = expiringWithinDays != null && expiringWithinDays > 0 ? expiringWithinDays : 7;
        LocalDate expiryWindow = today.plusDays(days);

        return all.stream()
                .filter(b -> {
                    if (hospitalRef != null && !hospitalRef.trim().isEmpty()) {
                        if (b.getHospital() == null || !b.getHospital().getHospitalReferenceId().equalsIgnoreCase(hospitalRef.trim())) {
                            return false;
                        }
                    }
                    if (bloodGroup != null && !bloodGroup.trim().isEmpty()) {
                        if (!b.getBloodGroup().equalsIgnoreCase(bloodGroup.trim())) {
                            return false;
                        }
                    }
                    if (componentType != null && !componentType.trim().isEmpty()) {
                        BloodComponentType ct = BloodComponentType.from(componentType);
                        if (b.getComponentType() != ct) {
                            return false;
                        }
                    }
                    if (status != null && !status.trim().isEmpty()) {
                        InventoryStatus st = InventoryStatus.from(status);
                        if (b.getStatus() != st) {
                            return false;
                        }
                    }
                    if (Boolean.TRUE.equals(expiringSoon)) {
                        if (b.isExpired() || b.getExpiryDate() == null || b.getExpiryDate().isAfter(expiryWindow)) {
                            return false;
                        }
                    }
                    return true;
                })
                .sorted(Comparator.comparing(BloodInventory::getExpiryDate, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(BloodInventoryResponseDto::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Aggregated summary of blood bank stock across all approved hospitals.
     */
    @Transactional
    public InventorySummaryDto getInventorySummary(Integer lowStockThreshold) {
        syncPastExpiryBatches();
        LocalDate today = LocalDate.now();
        int threshold = lowStockThreshold != null && lowStockThreshold >= 0 ? lowStockThreshold : 5;

        InventorySummaryDto summary = new InventorySummaryDto();
        summary.setTotalBatches(inventoryRepository.count());
        summary.setTotalAvailableUnits(inventoryRepository.countTotalAvailableUnits(today));
        summary.setExpiringSoonBatches(inventoryRepository.countExpiringSoonBatches(today, today.plusDays(7)));
        summary.setExpiredBatches(inventoryRepository.countExpiredBatches(today));
        summary.setLowStockBatches(inventoryRepository.findLowStockBatches(today, threshold).size());

        summary.setUnitsByBloodGroup(inventoryRepository.countAvailableUnitsByBloodGroup(today));
        summary.setUnitsByComponentType(inventoryRepository.countAvailableUnitsByComponentType(today));
        summary.setUnitsByHospital(inventoryRepository.countAvailableUnitsByHospital(today));

        return summary;
    }

    /**
     * Retrieves alerts for expiring or expired batches.
     */
    @Transactional
    public List<ExpiryAlertDto> getExpiryAlerts(Integer days) {
        syncPastExpiryBatches();
        LocalDate today = LocalDate.now();
        int windowDays = (days != null && days > 0) ? days : 7;
        LocalDate targetDate = today.plusDays(windowDays);

        List<BloodInventory> expiring = inventoryRepository.findExpiringSoonBatches(today, targetDate);
        List<BloodInventory> expired = inventoryRepository.findExpiredBatches(today);

        List<ExpiryAlertDto> alerts = new ArrayList<>();
        for (BloodInventory b : expired) {
            long daysUntil = b.getExpiryDate() != null ? ChronoUnit.DAYS.between(today, b.getExpiryDate()) : -1;
            alerts.add(new ExpiryAlertDto(
                    b.getInventoryReferenceId(),
                    b.getHospital().getHospitalReferenceId(),
                    b.getHospital().getHospitalName(),
                    b.getBloodGroup(),
                    b.getComponentType(),
                    b.getAvailableUnits(),
                    b.getExpiryDate(),
                    daysUntil,
                    b.getStatus()
            ));
        }
        for (BloodInventory b : expiring) {
            long daysUntil = ChronoUnit.DAYS.between(today, b.getExpiryDate());
            alerts.add(new ExpiryAlertDto(
                    b.getInventoryReferenceId(),
                    b.getHospital().getHospitalReferenceId(),
                    b.getHospital().getHospitalName(),
                    b.getBloodGroup(),
                    b.getComponentType(),
                    b.getAvailableUnits(),
                    b.getExpiryDate(),
                    daysUntil,
                    b.getStatus()
            ));
        }

        alerts.sort(Comparator.comparing(ExpiryAlertDto::getDaysUntilExpiry));
        return alerts;
    }

    /**
     * Retrieves low stock alerts for batches or blood groups below the specified threshold.
     */
    @Transactional
    public List<LowStockAlertDto> getLowStockAlerts(Integer threshold) {
        syncPastExpiryBatches();
        LocalDate today = LocalDate.now();
        int t = (threshold != null && threshold >= 0) ? threshold : 5;

        List<BloodInventory> lowStock = inventoryRepository.findLowStockBatches(today, t);
        return lowStock.stream()
                .map(b -> new LowStockAlertDto(
                        b.getHospital().getHospitalReferenceId(),
                        b.getHospital().getHospitalName(),
                        b.getHospital().getCity(),
                        b.getBloodGroup(),
                        b.getComponentType(),
                        b.getAvailableUnits(),
                        t
                ))
                .sorted(Comparator.comparingInt(LowStockAlertDto::getAvailableUnits))
                .collect(Collectors.toList());
    }

    /**
     * Public inventory breakdown for approved hospitals with blood banks (zero PII).
     */
    @Transactional(readOnly = true)
    public List<BloodInventoryResponseDto> getPublicHospitalInventory(String hospitalReferenceId) {
        LocalDate today = LocalDate.now();
        return inventoryRepository.findAvailableByHospitalRef(hospitalReferenceId, today).stream()
                .map(BloodInventoryResponseDto::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Automatically updates batches that have crossed their expiration date to EXPIRED.
     */
    @Transactional
    public int syncPastExpiryBatches() {
        LocalDate today = LocalDate.now();
        List<BloodInventory> expiredList = inventoryRepository.findPastExpiryBatchesNeedingSync(today);
        for (BloodInventory b : expiredList) {
            b.setStatus(InventoryStatus.EXPIRED);
        }
        if (!expiredList.isEmpty()) {
            inventoryRepository.saveAll(expiredList);
        }
        return expiredList.size();
    }

    private BloodInventory getEntityByReference(String referenceId) {
        if (referenceId == null || referenceId.trim().isEmpty()) {
            throw new IllegalArgumentException("Inventory reference identifier cannot be empty.");
        }
        return inventoryRepository.findByInventoryReferenceId(referenceId.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Inventory batch not found with reference ID: " + referenceId));
    }

    /* =========================================================================
     * Phase 4.4: Hospital-Owned Inventory Operations (Strict Ownership & Accreditation)
     * ========================================================================= */

    /**
     * Creates a new blood inventory batch for the authenticated hospital.
     * The hospital is derived strictly from the authenticated security principal.
     */
    @Transactional
    public BloodInventoryResponseDto createInventoryForHospital(Long authenticatedUserId,
                                                               Hospital hospital,
                                                               BloodInventoryRequestDto dto,
                                                               String operatorName) {
        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException(
                    "Only APPROVED hospitals may manage blood bank inventory. Current status: " + hospital.getStatus() + "."
            );
        }

        if (dto.getUnits() == null || dto.getUnits() < 0) {
            throw new IllegalArgumentException("Available units cannot be negative.");
        }

        String bloodGroup = normalizeBloodGroup(dto.getBloodGroup());
        BloodComponentType componentType = BloodComponentType.from(dto.getComponentType());

        LocalDate collectionDate = dto.getCollectionDate() != null ? dto.getCollectionDate() : LocalDate.now();
        if (dto.getExpiryDate() == null) {
            throw new IllegalArgumentException("Expiry date is required.");
        }
        if (dto.getExpiryDate().isBefore(collectionDate)) {
            throw new IllegalArgumentException("Expiry date (" + dto.getExpiryDate() + ") cannot be earlier than collection date (" + collectionDate + ").");
        }

        BloodInventory inventory = new BloodInventory();
        inventory.setHospital(hospital);
        inventory.setActorUserId(authenticatedUserId);
        inventory.setBloodGroup(bloodGroup);
        inventory.setComponentType(componentType);
        inventory.setAvailableUnits(dto.getUnits());
        inventory.setCollectionDate(collectionDate);
        inventory.setExpiryDate(dto.getExpiryDate());
        inventory.setStorageLocation(dto.getStorageLocation() != null ? dto.getStorageLocation().trim() : null);

        if (inventory.isExpired()) {
            inventory.setStatus(InventoryStatus.EXPIRED);
        } else {
            inventory.setStatus(InventoryStatus.AVAILABLE);
        }

        inventory.setInventoryReferenceId(generateUniqueReferenceId());
        BloodInventory saved = inventoryRepository.save(inventory);

        String actor = operatorName != null && !operatorName.trim().isEmpty() ? operatorName.trim() : hospital.getHospitalName();
        auditService.recordAction(
                "INVENTORY_CREATE",
                "INVENTORY",
                saved.getInventoryReferenceId(),
                actor,
                String.format("Hospital %s created batch %s: %d units of %s %s, expires %s",
                        hospital.getHospitalName(), saved.getInventoryReferenceId(),
                        saved.getAvailableUnits(), saved.getBloodGroup(), saved.getComponentType().getDisplayName(), saved.getExpiryDate())
        );

        return BloodInventoryResponseDto.fromEntity(saved);
    }

    /**
     * Lists inventory batches owned exclusively by this hospital.
     */
    @Transactional
    public List<BloodInventoryResponseDto> getHospitalInventory(Hospital hospital,
                                                                String bloodGroup,
                                                                String componentType,
                                                                String status) {
        syncPastExpiryBatches();
        List<BloodInventory> list = inventoryRepository.findByHospital_IdOrderByExpiryDateAsc(hospital.getId());

        return list.stream()
                .filter(b -> {
                    if (bloodGroup != null && !bloodGroup.trim().isEmpty() && !"ALL".equalsIgnoreCase(bloodGroup.trim())) {
                        if (!b.getBloodGroup().equalsIgnoreCase(bloodGroup.trim())) return false;
                    }
                    if (componentType != null && !componentType.trim().isEmpty() && !"ALL".equalsIgnoreCase(componentType.trim())) {
                        if (b.getComponentType() != BloodComponentType.from(componentType)) return false;
                    }
                    if (status != null && !status.trim().isEmpty() && !"ALL".equalsIgnoreCase(status.trim())) {
                        if (b.getStatus() != InventoryStatus.from(status)) return false;
                    }
                    return true;
                })
                .map(BloodInventoryResponseDto::fromEntity)
                .collect(Collectors.toList());
    }

    /**
     * Aggregated summary of blood bank stock exclusively for the authenticated hospital.
     */
    @Transactional
    public InventorySummaryDto getHospitalInventorySummary(Hospital hospital, Integer lowStockThreshold) {
        syncPastExpiryBatches();
        LocalDate today = LocalDate.now();
        int threshold = lowStockThreshold != null && lowStockThreshold >= 0 ? lowStockThreshold : 5;

        List<BloodInventory> batches = inventoryRepository.findByHospital_IdOrderByExpiryDateAsc(hospital.getId());

        long totalAvailableUnits = 0;
        long expiringSoonBatches = 0;
        long expiredBatches = 0;
        long lowStockBatches = 0;
        LocalDate expiryWindow = today.plusDays(7);

        Map<String, Long> bloodGroupMap = new HashMap<>();
        Map<String, Long> componentMap = new HashMap<>();

        for (BloodInventory b : batches) {
            b.syncExpiryStatus();
            if (b.getStatus() == InventoryStatus.AVAILABLE && !b.isExpired()) {
                int units = b.getAvailableUnits() != null ? b.getAvailableUnits() : 0;
                totalAvailableUnits += units;
                bloodGroupMap.put(b.getBloodGroup(), bloodGroupMap.getOrDefault(b.getBloodGroup(), 0L) + units);
                componentMap.put(b.getComponentType().name(), componentMap.getOrDefault(b.getComponentType().name(), 0L) + units);

                if (units <= threshold) {
                    lowStockBatches++;
                }
                if (b.getExpiryDate() != null && !b.getExpiryDate().isAfter(expiryWindow)) {
                    expiringSoonBatches++;
                }
            } else if (b.getStatus() == InventoryStatus.EXPIRED || b.isExpired()) {
                if (b.getStatus() != InventoryStatus.DISCARDED) {
                    expiredBatches++;
                }
            }
        }

        InventorySummaryDto summary = new InventorySummaryDto();
        summary.setTotalBatches((long) batches.size());
        summary.setTotalAvailableUnits(totalAvailableUnits);
        summary.setExpiringSoonBatches(expiringSoonBatches);
        summary.setExpiredBatches(expiredBatches);
        summary.setLowStockBatches((int) lowStockBatches);

        List<com.haemalink.backend.dto.analytics.GroupCountDto> groupList = new ArrayList<>();
        bloodGroupMap.forEach((k, v) -> groupList.add(new com.haemalink.backend.dto.analytics.GroupCountDto(k, v)));
        summary.setUnitsByBloodGroup(groupList);

        List<com.haemalink.backend.dto.analytics.GroupCountDto> compList = new ArrayList<>();
        componentMap.forEach((k, v) -> compList.add(new com.haemalink.backend.dto.analytics.GroupCountDto(k, v)));
        summary.setUnitsByComponentType(compList);

        summary.setUnitsByHospital(List.of(new com.haemalink.backend.dto.analytics.GroupCountDto(hospital.getHospitalName(), totalAvailableUnits)));

        return summary;
    }

    /**
     * Updates permitted batch details for an inventory batch owned by the authenticated hospital.
     */
    @Transactional
    public BloodInventoryResponseDto updateInventoryForHospital(Long authenticatedUserId,
                                                               Hospital hospital,
                                                               String referenceId,
                                                               BloodInventoryRequestDto dto,
                                                               String operatorName) {
        BloodInventory inventory = getEntityByReference(referenceId);
        assertHospitalOwnership(inventory, hospital);

        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException("Only APPROVED hospitals may modify inventory.");
        }

        if (dto.getUnits() != null) {
            if (dto.getUnits() < 0) throw new IllegalArgumentException("Available units cannot be negative.");
            inventory.setAvailableUnits(dto.getUnits());
        }
        if (dto.getBloodGroup() != null) {
            inventory.setBloodGroup(normalizeBloodGroup(dto.getBloodGroup()));
        }
        if (dto.getComponentType() != null) {
            inventory.setComponentType(BloodComponentType.from(dto.getComponentType()));
        }
        if (dto.getCollectionDate() != null) {
            inventory.setCollectionDate(dto.getCollectionDate());
        }
        if (dto.getExpiryDate() != null) {
            if (dto.getExpiryDate().isBefore(inventory.getCollectionDate())) {
                throw new IllegalArgumentException("Expiry date cannot be earlier than collection date.");
            }
            inventory.setExpiryDate(dto.getExpiryDate());
        }
        if (dto.getStorageLocation() != null) {
            inventory.setStorageLocation(dto.getStorageLocation().trim());
        }

        inventory.setActorUserId(authenticatedUserId);
        inventory.syncExpiryStatus();
        BloodInventory saved = inventoryRepository.save(inventory);

        String actor = operatorName != null && !operatorName.trim().isEmpty() ? operatorName.trim() : hospital.getHospitalName();
        auditService.recordAction(
                "INVENTORY_UPDATE",
                "INVENTORY",
                saved.getInventoryReferenceId(),
                actor,
                String.format("Hospital %s updated batch %s details", hospital.getHospitalName(), saved.getInventoryReferenceId())
        );

        return BloodInventoryResponseDto.fromEntity(saved);
    }

    /**
     * Audited stock adjustment for a batch owned by the authenticated hospital.
     */
    @Transactional
    public BloodInventoryResponseDto adjustStockForHospital(Long authenticatedUserId,
                                                            Hospital hospital,
                                                            String referenceId,
                                                            StockAdjustmentDto dto,
                                                            String operatorName) {
        BloodInventory inventory = getEntityByReference(referenceId);
        assertHospitalOwnership(inventory, hospital);

        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException("Only APPROVED hospitals may adjust inventory stock.");
        }

        if (dto.getNewUnits() == null || dto.getNewUnits() < 0) {
            throw new IllegalArgumentException("Available units cannot be negative.");
        }
        if (dto.getReason() == null || dto.getReason().trim().isEmpty()) {
            throw new IllegalArgumentException("Reason for stock adjustment is required for clinical audit compliance.");
        }

        int previousUnits = inventory.getAvailableUnits() != null ? inventory.getAvailableUnits() : 0;
        int newUnits = dto.getNewUnits();
        int delta = newUnits - previousUnits;

        inventory.setAvailableUnits(newUnits);
        inventory.setActorUserId(authenticatedUserId);
        inventory.syncExpiryStatus();
        BloodInventory saved = inventoryRepository.save(inventory);

        String actor = operatorName != null && !operatorName.trim().isEmpty() ? operatorName.trim() : hospital.getHospitalName();
        auditService.recordAction(
                "INVENTORY_STOCK_ADJUSTMENT",
                "INVENTORY",
                saved.getInventoryReferenceId(),
                actor,
                String.format("Hospital %s adjusted batch %s from %d to %d units (delta: %+d). Reason: %s",
                        hospital.getHospitalName(), saved.getInventoryReferenceId(), previousUnits, newUnits, delta, dto.getReason().trim())
        );

        return BloodInventoryResponseDto.fromEntity(saved);
    }

    /**
     * Updates batch status for a batch owned by the authenticated hospital.
     */
    @Transactional
    public BloodInventoryResponseDto updateStatusForHospital(Long authenticatedUserId,
                                                             Hospital hospital,
                                                             String referenceId,
                                                             InventoryStatusUpdateDto dto,
                                                             String operatorName) {
        BloodInventory inventory = getEntityByReference(referenceId);
        assertHospitalOwnership(inventory, hospital);

        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException("Only APPROVED hospitals may manage inventory status.");
        }

        if (dto.getStatus() == null || dto.getStatus().trim().isEmpty()) {
            throw new IllegalArgumentException("Target inventory status is required.");
        }
        if (dto.getReason() == null || dto.getReason().trim().isEmpty()) {
            throw new IllegalArgumentException("Reason for status transition is required for audit trail.");
        }

        InventoryStatus targetStatus = InventoryStatus.from(dto.getStatus());
        if (targetStatus == InventoryStatus.AVAILABLE && inventory.isExpired()) {
            throw new IllegalArgumentException("Batch has expired (" + inventory.getExpiryDate() + ") and cannot be marked as AVAILABLE.");
        }

        InventoryStatus oldStatus = inventory.getStatus();
        inventory.setStatus(targetStatus);
        inventory.setActorUserId(authenticatedUserId);
        BloodInventory saved = inventoryRepository.save(inventory);

        String actor = operatorName != null && !operatorName.trim().isEmpty() ? operatorName.trim() : hospital.getHospitalName();
        auditService.recordAction(
                "INVENTORY_STATUS_CHANGE",
                "INVENTORY",
                saved.getInventoryReferenceId(),
                actor,
                String.format("Hospital %s transitioned batch %s from %s to %s. Reason: %s",
                        hospital.getHospitalName(), saved.getInventoryReferenceId(), oldStatus, targetStatus, dto.getReason().trim())
        );

        return BloodInventoryResponseDto.fromEntity(saved);
    }

    /**
     * Biohazard discard for a batch owned by the authenticated hospital.
     */
    @Transactional
    public BloodInventoryResponseDto discardInventoryForHospital(Long authenticatedUserId,
                                                                 Hospital hospital,
                                                                 String referenceId,
                                                                 InventoryStatusUpdateDto dto,
                                                                 String operatorName) {
        BloodInventory inventory = getEntityByReference(referenceId);
        assertHospitalOwnership(inventory, hospital);

        if (hospital.getStatus() != HospitalStatus.APPROVED) {
            throw new ForbiddenOperationException("Only APPROVED hospitals may perform discard operations.");
        }

        String reason = dto != null && dto.getReason() != null && !dto.getReason().trim().isEmpty()
                ? dto.getReason().trim() : "Clinical biohazard / expired destruction";

        int discardedUnits = inventory.getAvailableUnits() != null ? inventory.getAvailableUnits() : 0;
        inventory.setAvailableUnits(0);
        inventory.setStatus(InventoryStatus.DISCARDED);
        inventory.setActorUserId(authenticatedUserId);
        BloodInventory saved = inventoryRepository.save(inventory);

        String actor = operatorName != null && !operatorName.trim().isEmpty() ? operatorName.trim() : hospital.getHospitalName();
        auditService.recordAction(
                "INVENTORY_DISCARD",
                "INVENTORY",
                saved.getInventoryReferenceId(),
                actor,
                String.format("Hospital %s discarded batch %s: %d units disposed. Reason: %s",
                        hospital.getHospitalName(), saved.getInventoryReferenceId(), discardedUnits, reason)
        );

        return BloodInventoryResponseDto.fromEntity(saved);
    }

    /**
     * Strictly validates that the inventory batch belongs to the given hospital.
     * Rejects cross-hospital access attempts with 403 Forbidden.
     */
    private void assertHospitalOwnership(BloodInventory inventory, Hospital hospital) {
        if (inventory.getHospital() == null || !inventory.getHospital().getId().equals(hospital.getId())) {
            throw new ForbiddenOperationException(
                    "Access Denied: You do not own this inventory batch."
            );
        }
    }

    private String generateUniqueReferenceId() {
        String refId;
        do {
            refId = "INV-" + (1000 + (int) (Math.random() * 9000));
        } while (inventoryRepository.existsByInventoryReferenceId(refId));
        return refId;
    }
}
