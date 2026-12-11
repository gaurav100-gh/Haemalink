package com.haemalink.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.User;

import java.time.LocalDateTime;

/**
 * Composite profile representation for the authenticated donor portal.
 * Respects healthcare privacy: omits internal reviewer IDs and confidential medical notes.
 */
public class DonorProfileDto {

    private Long userId;
    private String username;
    private String userEmail;
    private String fullName;

    @JsonProperty("isLinked")
    private boolean isLinked;

    private Long donorId;
    private String donorReferenceId;
    private String bloodGroup;
    private Integer age;
    private String gender;
    private String city;
    private String location;
    private String phone;
    private String lastDonated;
    private String availabilityStatus;
    private String medicalStatus;
    private LocalDateTime availabilityUpdatedAt;
    private LocalDateTime medicalReviewedAt;
    private LocalDateTime registeredAt;

    public DonorProfileDto() {
    }

    public static DonorProfileDto from(User user, Donor donor) {
        DonorProfileDto dto = new DonorProfileDto();
        if (user != null) {
            dto.setUserId(user.getId());
            dto.setUsername(user.getUsername());
            dto.setUserEmail(user.getEmail());
            dto.setFullName(user.getFullName());
        }

        if (donor != null) {
            dto.setLinked(true);
            dto.setDonorId(donor.getId());
            dto.setDonorReferenceId(donor.getDonorReferenceId());
            dto.setBloodGroup(donor.getBloodGroup());
            dto.setAge(donor.getAge());
            dto.setGender(donor.getGender());
            dto.setCity(donor.getCity());
            dto.setLocation(donor.getLocation());
            dto.setPhone(donor.getPhone());
            dto.setLastDonated(donor.getLastDonated());
            dto.setAvailabilityStatus(donor.getAvailabilityStatus());
            dto.setMedicalStatus(donor.getMedicalStatus() != null ? donor.getMedicalStatus().name() : "UNVERIFIED");
            dto.setAvailabilityUpdatedAt(donor.getAvailabilityUpdatedAt());
            dto.setMedicalReviewedAt(donor.getMedicalReviewedAt());
            dto.setRegisteredAt(donor.getRegisteredAt());
            if (dto.getFullName() == null || dto.getFullName().trim().isEmpty()) {
                dto.setFullName(donor.getFullName());
            }
        } else {
            dto.setLinked(false);
            dto.setMedicalStatus("UNVERIFIED");
            dto.setAvailabilityStatus("Temporarily Unavailable");
        }

        return dto;
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getUserEmail() {
        return userEmail;
    }

    public void setUserEmail(String userEmail) {
        this.userEmail = userEmail;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public boolean isLinked() {
        return isLinked;
    }

    public void setLinked(boolean linked) {
        isLinked = linked;
    }

    public Long getDonorId() {
        return donorId;
    }

    public void setDonorId(Long donorId) {
        this.donorId = donorId;
    }

    public String getDonorReferenceId() {
        return donorReferenceId;
    }

    public void setDonorReferenceId(String donorReferenceId) {
        this.donorReferenceId = donorReferenceId;
    }

    public String getBloodGroup() {
        return bloodGroup;
    }

    public void setBloodGroup(String bloodGroup) {
        this.bloodGroup = bloodGroup;
    }

    public Integer getAge() {
        return age;
    }

    public void setAge(Integer age) {
        this.age = age;
    }

    public String getGender() {
        return gender;
    }

    public void setGender(String gender) {
        this.gender = gender;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getLastDonated() {
        return lastDonated;
    }

    public void setLastDonated(String lastDonated) {
        this.lastDonated = lastDonated;
    }

    public String getAvailabilityStatus() {
        return availabilityStatus;
    }

    public void setAvailabilityStatus(String availabilityStatus) {
        this.availabilityStatus = availabilityStatus;
    }

    public String getMedicalStatus() {
        return medicalStatus;
    }

    public void setMedicalStatus(String medicalStatus) {
        this.medicalStatus = medicalStatus;
    }

    public LocalDateTime getAvailabilityUpdatedAt() {
        return availabilityUpdatedAt;
    }

    public void setAvailabilityUpdatedAt(LocalDateTime availabilityUpdatedAt) {
        this.availabilityUpdatedAt = availabilityUpdatedAt;
    }

    public LocalDateTime getMedicalReviewedAt() {
        return medicalReviewedAt;
    }

    public void setMedicalReviewedAt(LocalDateTime medicalReviewedAt) {
        this.medicalReviewedAt = medicalReviewedAt;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }

    public void setRegisteredAt(LocalDateTime registeredAt) {
        this.registeredAt = registeredAt;
    }
}
