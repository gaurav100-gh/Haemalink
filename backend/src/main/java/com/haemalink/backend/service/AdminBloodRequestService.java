package com.haemalink.backend.service;

import com.haemalink.backend.dto.AdminRequestUpdateDto;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.BloodRequest;
import com.haemalink.backend.repository.BloodRequestRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Administrative governance and triage management for blood requests.
 */
@Service
public class AdminBloodRequestService {

    private final BloodRequestRepository bloodRequestRepository;
    private final AdminAuditService auditService;

    public AdminBloodRequestService(BloodRequestRepository bloodRequestRepository, AdminAuditService auditService) {
        this.bloodRequestRepository = bloodRequestRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<BloodRequest> getAllRequests(String status) {
        if (status == null || status.trim().isEmpty() || "ALL".equalsIgnoreCase(status.trim())) {
            return bloodRequestRepository.findAllByOrderByCreatedAtDesc();
        }
        return bloodRequestRepository.findByStatusOrderByCreatedAtDesc(status.trim());
    }

    @Transactional(readOnly = true)
    public BloodRequest getRequestByTicket(String ticketId) {
        return bloodRequestRepository.findByTicketId(ticketId)
                .orElseThrow(() -> new ResourceNotFoundException("Blood request not found with ticket " + ticketId));
    }

    @Transactional
    public BloodRequest updateRequest(String ticketId, AdminRequestUpdateDto updateDto) {
        BloodRequest req = getRequestByTicket(ticketId);

        StringBuilder changeLog = new StringBuilder();

        if (updateDto.getStatus() != null && !updateDto.getStatus().trim().isEmpty()) {
            String oldStatus = req.getStatus();
            req.setStatus(updateDto.getStatus().trim());
            changeLog.append("Status: ").append(oldStatus).append(" -> ").append(req.getStatus()).append("; ");
        }

        if (updateDto.getPriority() != null && !updateDto.getPriority().trim().isEmpty()) {
            String oldPriority = req.getPriority();
            req.setPriority(updateDto.getPriority().trim());
            changeLog.append("Priority: ").append(oldPriority).append(" -> ").append(req.getPriority()).append("; ");
        }

        if (updateDto.getNotes() != null && !updateDto.getNotes().trim().isEmpty()) {
            req.setNotes(updateDto.getNotes().trim());
            changeLog.append("Notes updated; ");
        }

        BloodRequest saved = bloodRequestRepository.save(req);

        auditService.recordAction(
                "REQUEST_UPDATE",
                "BLOOD_REQUEST",
                req.getTicketId(),
                updateDto.getOperatorName(),
                changeLog.toString().trim()
        );

        return saved;
    }
}
