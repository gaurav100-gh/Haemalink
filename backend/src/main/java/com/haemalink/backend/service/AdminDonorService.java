package com.haemalink.backend.service;

import com.haemalink.backend.dto.AdminDonorDetailDto;
import com.haemalink.backend.dto.AdminDonorRevealRequestDto;
import com.haemalink.backend.exception.ResourceNotFoundException;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorMedicalStatus;
import com.haemalink.backend.model.DonorVerificationEvent;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.DonorVerificationEventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Administrative donor governance.
 * Contact details remain masked by default. Any authorized reveal generates an
 * audit record with operator name and clinical justification.
 */
@Service
public class AdminDonorService {

    private final DonorRepository donorRepository;
    private final DonorVerificationEventRepository eventRepository;
    private final AdminAuditService auditService;

    public AdminDonorService(DonorRepository donorRepository,
                             DonorVerificationEventRepository eventRepository,
                             AdminAuditService auditService) {
        this.donorRepository = donorRepository;
        this.eventRepository = eventRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<AdminDonorDetailDto> getAllDonors(DonorMedicalStatus medicalStatus) {
        List<Donor> donors;
        if (medicalStatus != null) {
            donors = donorRepository.findByMedicalStatusOrderByRegisteredAtDesc(medicalStatus);
        } else {
            donors = donorRepository.findAllByOrderByRegisteredAtDesc();
        }

        // Contact info is masked by default
        return donors.stream()
                .map(d -> AdminDonorDetailDto.from(d, false))
                .toList();
    }

    @Transactional(readOnly = true)
    public AdminDonorDetailDto getDonorByReference(String donorReferenceId) {
        Donor donor = donorRepository.findByDonorReferenceId(donorReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Donor not found with reference " + donorReferenceId));
        return AdminDonorDetailDto.from(donor, false);
    }

    @Transactional
    public AdminDonorDetailDto revealDonorContact(String donorReferenceId, AdminDonorRevealRequestDto request) {
        if (request == null || request.getReason() == null) {
            throw new IllegalArgumentException("A justification reason is required for healthcare audit tracking.");
        }

        DonorRevealJustificationValidator.validateJustification(request.getReason());

        Donor donor = donorRepository.findByDonorReferenceId(donorReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Donor not found with reference " + donorReferenceId));

        String operator = request.getOperatorName() != null ? request.getOperatorName().trim() : "Super Admin";
        String reason = request.getReason().trim();

        auditService.recordAction(
                "DONOR_CONTACT_REVEAL",
                "DONOR",
                donor.getDonorReferenceId(),
                operator,
                "Donor phone and email unmasked. Justification: " + reason
        );

        return AdminDonorDetailDto.from(donor, true);
    }

    @Transactional(readOnly = true)
    public List<DonorVerificationEvent> getDonorVerificationHistory(String donorReferenceId) {
        Donor donor = donorRepository.findByDonorReferenceId(donorReferenceId)
                .orElseThrow(() -> new ResourceNotFoundException("Donor not found with reference " + donorReferenceId));
        return eventRepository.findByDonorIdOrderByCreatedAtDesc(donor.getId());
    }
}
