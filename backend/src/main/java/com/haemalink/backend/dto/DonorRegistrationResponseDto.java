package com.haemalink.backend.dto;

import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorMedicalStatus;

import java.time.LocalDateTime;

/**
 * Response returned to the donor who just registered.
 *
 * <p>Contains only what the confirmation screen renders. Email and phone are
 * not echoed back, so no public response ever carries donor contact details.</p>
 */
public class DonorRegistrationResponseDto {

    private Long id;
    private String donorReferenceId;
    private String fullName;
    private String bloodGroup;
    private String city;
    private String location;
    private Integer age;
    private String gender;
    private String availabilityStatus;
    private String lastDonated;
    private DonorMedicalStatus medicalStatus;
    private LocalDateTime registeredAt;

    public DonorRegistrationResponseDto() {
    }

    public static DonorRegistrationResponseDto from(Donor donor) {
        DonorRegistrationResponseDto dto = new DonorRegistrationResponseDto();
        dto.id = donor.getId();
        dto.donorReferenceId = donor.getDonorReferenceId();
        dto.fullName = donor.getFullName();
        dto.bloodGroup = donor.getBloodGroup();
        dto.city = donor.getCity();
        dto.location = donor.getLocation();
        dto.age = donor.getAge();
        dto.gender = donor.getGender();
        dto.availabilityStatus = donor.getAvailabilityStatus();
        dto.lastDonated = donor.getLastDonated();
        dto.medicalStatus = donor.getMedicalStatus();
        dto.registeredAt = donor.getRegisteredAt();
        return dto;
    }

    public Long getId() {
        return id;
    }

    public String getDonorReferenceId() {
        return donorReferenceId;
    }

    public String getFullName() {
        return fullName;
    }

    public String getBloodGroup() {
        return bloodGroup;
    }

    public String getCity() {
        return city;
    }

    public String getLocation() {
        return location;
    }

    public Integer getAge() {
        return age;
    }

    public String getGender() {
        return gender;
    }

    public String getAvailabilityStatus() {
        return availabilityStatus;
    }

    public String getLastDonated() {
        return lastDonated;
    }

    public DonorMedicalStatus getMedicalStatus() {
        return medicalStatus;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }
}
