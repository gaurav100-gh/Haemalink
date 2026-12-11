package com.haemalink.backend.service;

import com.haemalink.backend.dto.BloodRequestDto;
import com.haemalink.backend.dto.HospitalRequestStatusUpdateDto;
import com.haemalink.backend.exception.ForbiddenOperationException;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.repository.BloodRequestRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
public class BloodRequestService {

    private final BloodRequestRepository bloodRequestRepository;
    private final AdminAuditService auditService;

    @Autowired
    public BloodRequestService(BloodRequestRepository bloodRequestRepository,
                               AdminAuditService auditService) {
        this.bloodRequestRepository = bloodRequestRepository;
        this.auditService = auditService;
    }

    @Transactional
    public BloodRequest createBloodRequest(BloodRequestDto dto) {
        BloodRequest req = new BloodRequest();
        req.setPatientName(dto.getPatientName().trim());
        req.setBloodGroup(dto.getBloodGroup().trim());
        req.setUnitsRequired(dto.getUnitsRequired());
        req.setHospitalName(dto.getHospitalName().trim());
        req.setCity(dto.getCity().trim());
        req.setLocation(dto.getLocation().trim());
        req.setContactNumber(dto.getContactNumber().trim());
        req.setRequiredDate(dto.getRequiredDate().trim());
        req.setPriority(dto.getPriority().trim());
        req.setNotes(dto.getNotes() != null && !dto.getNotes().trim().isEmpty() ? dto.getNotes().trim() : "Emergency transfusion request logged via hospital triage.");
        req.setStatus("Active Matching");

        // Generate unique ticket ID
        String ticket = "REQ-" + (10000 + (int) (Math.random() * 90000));
        while (bloodRequestRepository.findByTicketId(ticket).isPresent()) {
            ticket = "REQ-" + (10000 + (int) (Math.random() * 90000));
        }
        req.setTicketId(ticket);

        return bloodRequestRepository.save(req);
    }

    public List<BloodRequest> getAllRequests() {
        return bloodRequestRepository.findAllByOrderByCreatedAtDesc();
    }

    public Optional<BloodRequest> getRequestById(Long id) {
        return bloodRequestRepository.findById(id);
    }

    public Optional<BloodRequest> getRequestByTicketId(String ticketId) {
        return bloodRequestRepository.findByTicketId(ticketId);
    }

    /* =========================================================================
     * Phase 4.4: Hospital Request Integration & Ownership Enforcement
     * ========================================================================= */

    /**
     * Lists blood requests associated with the authenticated hospital.
     */
    @Transactional(readOnly = true)
    public List<BloodRequest> getRequestsForHospital(Hospital hospital) {
        return bloodRequestRepository.findByHospitalIdOrHospitalNameIgnoreCase(
                hospital.getId(), hospital.getHospitalName());
    }

    /**
     * Updates status of a blood request owned by or assigned to the authenticated hospital.
     * Rejects requests belonging to other hospitals with 403 Forbidden.
     */
    @Transactional
    public BloodRequest updateRequestStatusForHospital(Long authenticatedUserId,
                                                      Hospital hospital,
                                                      String ticketId,
                                                      HospitalRequestStatusUpdateDto dto,
                                                      String operatorName) {
        BloodRequest req = bloodRequestRepository.findByTicketId(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Blood request not found with ticket: " + ticketId));

        // Strict ownership check: if hospitalId is explicitly set on the request, it must match this hospital
        boolean ownedByHospital = req.getHospitalId() != null
                ? req.getHospitalId().equals(hospital.getId())
                : (req.getHospitalName() != null
                        && req.getHospitalName().equalsIgnoreCase(hospital.getHospitalName().trim()));

        if (!ownedByHospital) {
            throw new ForbiddenOperationException("Access Denied: You cannot modify a blood request belonging to another hospital.");
        }

        String oldStatus = req.getStatus();
        String newStatus = dto.getStatus().trim();
        req.setStatus(newStatus);
        req.setHospitalId(hospital.getId());
        req.setActorUserId(authenticatedUserId);

        if (dto.getNotes() != null && !dto.getNotes().trim().isEmpty()) {
            String existingNotes = req.getNotes() != null ? req.getNotes() : "";
            req.setNotes(existingNotes + " [Hospital update: " + dto.getNotes().trim() + "]");
        }

        BloodRequest saved = bloodRequestRepository.save(req);

        String actor = operatorName != null && !operatorName.trim().isEmpty() ? operatorName.trim() : hospital.getHospitalName();
        auditService.recordAction(
                "REQUEST_STATUS_UPDATE",
                "BLOOD_REQUEST",
                saved.getTicketId(),
                actor,
                String.format("Hospital %s updated request %s status from %s to %s",
                        hospital.getHospitalName(), saved.getTicketId(), oldStatus, newStatus)
        );

        return saved;
    }
}

