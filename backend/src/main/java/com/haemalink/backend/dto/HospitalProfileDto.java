package com.haemalink.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.HospitalStatus;
import com.haemalink.backend.model.User;

import java.time.LocalDateTime;

/**
 * Composite profile DTO representing an authenticated hospital user and their linked institutional profile.
 */
public class HospitalProfileDto {

    private Long userId;
    private String username;
    private String userEmail;
    private String userFullName;

    @JsonProperty("isLinked")
    private boolean isLinked;

    // Institutional record fields (null if not yet linked)
    private Long hospitalId;
    private String hospitalReferenceId;
    private String hospitalName;
    private String regNumber;
    private String email;
    private String phone;
    private String address;
    private String city;
    private String contactPerson;
    private String hospitalType;
    private Boolean bloodBankAvailable;
    private HospitalStatus status;
    private LocalDateTime registeredAt;
    private LocalDateTime reviewedAt;
    private String reviewerNotes;

    public HospitalProfileDto() {
    }

    public static HospitalProfileDto from(User user, Hospital hospital) {
        HospitalProfileDto dto = new HospitalProfileDto();
        dto.setUserId(user.getId());
        dto.setUsername(user.getUsername());
        dto.setUserEmail(user.getEmail());
        dto.setUserFullName(user.getFullName());

        if (hospital != null) {
            dto.setLinked(true);
            dto.setHospitalId(hospital.getId());
            dto.setHospitalReferenceId(hospital.getHospitalReferenceId());
            dto.setHospitalName(hospital.getHospitalName());
            dto.setRegNumber(hospital.getRegNumber());
            dto.setEmail(hospital.getEmail());
            dto.setPhone(hospital.getPhone());
            dto.setAddress(hospital.getAddress());
            dto.setCity(hospital.getCity());
            dto.setContactPerson(hospital.getContactPerson());
            dto.setHospitalType(hospital.getHospitalType());
            dto.setBloodBankAvailable(hospital.getBloodBankAvailable());
            dto.setStatus(hospital.getStatus());
            dto.setRegisteredAt(hospital.getRegisteredAt());
            dto.setReviewedAt(hospital.getReviewedAt());
            dto.setReviewerNotes(hospital.getReviewerNotes());
        } else {
            dto.setLinked(false);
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

    public String getUserFullName() {
        return userFullName;
    }

    public void setUserFullName(String userFullName) {
        this.userFullName = userFullName;
    }

    @JsonProperty("isLinked")
    public boolean isLinked() {
        return isLinked;
    }

    public void setLinked(boolean linked) {
        isLinked = linked;
    }

    public Long getHospitalId() {
        return hospitalId;
    }

    public void setHospitalId(Long hospitalId) {
        this.hospitalId = hospitalId;
    }

    public String getHospitalReferenceId() {
        return hospitalReferenceId;
    }

    public void setHospitalReferenceId(String hospitalReferenceId) {
        this.hospitalReferenceId = hospitalReferenceId;
    }

    public String getHospitalName() {
        return hospitalName;
    }

    public void setHospitalName(String hospitalName) {
        this.hospitalName = hospitalName;
    }

    public String getRegNumber() {
        return regNumber;
    }

    public void setRegNumber(String regNumber) {
        this.regNumber = regNumber;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }

    public String getContactPerson() {
        return contactPerson;
    }

    public void setContactPerson(String contactPerson) {
        this.contactPerson = contactPerson;
    }

    public String getHospitalType() {
        return hospitalType;
    }

    public void setHospitalType(String hospitalType) {
        this.hospitalType = hospitalType;
    }

    public Boolean getBloodBankAvailable() {
        return bloodBankAvailable;
    }

    public void setBloodBankAvailable(Boolean bloodBankAvailable) {
        this.bloodBankAvailable = bloodBankAvailable;
    }

    public HospitalStatus getStatus() {
        return status;
    }

    public void setStatus(HospitalStatus status) {
        this.status = status;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }

    public void setRegisteredAt(LocalDateTime registeredAt) {
        this.registeredAt = registeredAt;
    }

    public LocalDateTime getReviewedAt() {
        return reviewedAt;
    }

    public void setReviewedAt(LocalDateTime reviewedAt) {
        this.reviewedAt = reviewedAt;
    }

    public String getReviewerNotes() {
        return reviewerNotes;
    }

    public void setReviewerNotes(String reviewerNotes) {
        this.reviewerNotes = reviewerNotes;
    }
}
