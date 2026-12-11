package com.haemalink.backend.dto;

import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorMedicalStatus;

import java.time.LocalDateTime;

/**
 * Queue item for the doctor verification console. Reachable only through the
 * admin-key protected endpoints, so it may carry the internal clinical note.
 */
public class DonorVerificationQueueItemDto {

    private String donorReferenceId;
    private String displayName;
    private String bloodGroup;
    private String city;
    private Integer age;
    private String availabilityStatus;
    private DonorMedicalStatus medicalStatus;
    private String medicalNotes;
    private LocalDateTime registeredAt;

    public DonorVerificationQueueItemDto() {
    }

    public static DonorVerificationQueueItemDto from(Donor donor) {
        DonorVerificationQueueItemDto dto = new DonorVerificationQueueItemDto();
        dto.donorReferenceId = donor.getDonorReferenceId();
        dto.displayName = donor.getDisplayName();
        dto.bloodGroup = donor.getBloodGroup();
        dto.city = donor.getCity();
        dto.age = donor.getAge();
        dto.availabilityStatus = donor.getAvailabilityStatus();
        dto.medicalStatus = donor.getMedicalStatus();
        dto.medicalNotes = donor.getMedicalNotes();
        dto.registeredAt = donor.getRegisteredAt();
        return dto;
    }

    public String getDonorReferenceId() {
        return donorReferenceId;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getBloodGroup() {
        return bloodGroup;
    }

    public String getCity() {
        return city;
    }

    public Integer getAge() {
        return age;
    }

    public String getAvailabilityStatus() {
        return availabilityStatus;
    }

    public DonorMedicalStatus getMedicalStatus() {
        return medicalStatus;
    }

    public String getMedicalNotes() {
        return medicalNotes;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }
}
