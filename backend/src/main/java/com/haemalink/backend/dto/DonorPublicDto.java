package com.haemalink.backend.dto;

import com.haemalink.backend.model.Donor;

/**
 * Public projection of a donor.
 *
 * <p>Deliberately excludes email, phone, internal medical notes, reviewer
 * identity and the database id. These fields must never be returned by a
 * public endpoint.</p>
 */
public class DonorPublicDto {

    private String donorReferenceId;
    private String displayName;
    private String bloodGroup;
    private String city;
    private String location;
    private String availabilityStatus;
    private Integer age;
    private String gender;
    private String lastDonated;
    private boolean medicalVerified;

    public DonorPublicDto() {
    }

    public static DonorPublicDto from(Donor donor) {
        DonorPublicDto dto = new DonorPublicDto();
        dto.donorReferenceId = donor.getDonorReferenceId();
        dto.displayName = donor.getDisplayName();
        dto.bloodGroup = donor.getBloodGroup();
        dto.city = donor.getCity();
        dto.location = donor.getLocation();
        dto.availabilityStatus = donor.getAvailabilityStatus();
        dto.age = donor.getAge();
        dto.gender = donor.getGender();
        dto.lastDonated = donor.getLastDonated();
        dto.medicalVerified = donor.isMedicallyApproved();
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

    public String getLocation() {
        return location;
    }

    public String getAvailabilityStatus() {
        return availabilityStatus;
    }

    public Integer getAge() {
        return age;
    }

    public String getGender() {
        return gender;
    }

    public String getLastDonated() {
        return lastDonated;
    }

    public boolean isMedicalVerified() {
        return medicalVerified;
    }
}
