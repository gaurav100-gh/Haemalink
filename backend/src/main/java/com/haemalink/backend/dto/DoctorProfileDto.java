package com.haemalink.backend.dto;

import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;
import com.haemalink.backend.model.Hospital;
import com.haemalink.backend.model.User;

import java.time.LocalDateTime;

/**
 * Composite profile DTO representing an authenticated doctor and their linked clinical record.
 */
public class DoctorProfileDto {

    private Long userId;
    private String username;
    private String userEmail;
    private String userFullName;

    @com.fasterxml.jackson.annotation.JsonProperty("isLinked")
    private boolean isLinked;

    // Clinical record fields (null if not yet linked)
    private Long doctorId;
    private String doctorReferenceId;
    private String clinicalFullName;
    private String clinicalEmail;
    private String phone;
    private String regNumber;
    private String specialization;
    private Long hospitalId;
    private String hospitalReferenceId;
    private String hospitalName;
    private String hospitalStatus;
    private DoctorStatus status;
    private LocalDateTime registeredAt;
    private LocalDateTime verifiedAt;

    public DoctorProfileDto() {
    }

    public static DoctorProfileDto from(User user, Doctor doctor) {
        return from(user, doctor, null);
    }

    public static DoctorProfileDto from(User user, Doctor doctor, Hospital affiliatedHospital) {
        DoctorProfileDto dto = new DoctorProfileDto();
        dto.setUserId(user.getId());
        dto.setUsername(user.getUsername());
        dto.setUserEmail(user.getEmail());
        dto.setUserFullName(user.getFullName());

        if (doctor != null) {
            dto.setLinked(true);
            dto.setDoctorId(doctor.getId());
            dto.setDoctorReferenceId(doctor.getDoctorReferenceId());
            dto.setClinicalFullName(doctor.getFullName());
            dto.setClinicalEmail(doctor.getEmail());
            dto.setPhone(doctor.getPhone());
            dto.setRegNumber(doctor.getRegNumber());
            dto.setSpecialization(doctor.getSpecialization());
            dto.setHospitalId(doctor.getHospitalId());
            if (affiliatedHospital != null) {
                dto.setHospitalReferenceId(affiliatedHospital.getHospitalReferenceId());
                dto.setHospitalName(affiliatedHospital.getHospitalName());
                dto.setHospitalStatus(affiliatedHospital.getStatus() != null ? affiliatedHospital.getStatus().name() : null);
            }
            dto.setStatus(doctor.getStatus());
            dto.setRegisteredAt(doctor.getRegisteredAt());
            dto.setVerifiedAt(doctor.getVerifiedAt());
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

    public boolean isLinked() {
        return isLinked;
    }

    public void setLinked(boolean linked) {
        isLinked = linked;
    }

    public Long getDoctorId() {
        return doctorId;
    }

    public void setDoctorId(Long doctorId) {
        this.doctorId = doctorId;
    }

    public String getDoctorReferenceId() {
        return doctorReferenceId;
    }

    public void setDoctorReferenceId(String doctorReferenceId) {
        this.doctorReferenceId = doctorReferenceId;
    }

    public String getClinicalFullName() {
        return clinicalFullName;
    }

    public void setClinicalFullName(String clinicalFullName) {
        this.clinicalFullName = clinicalFullName;
    }

    public String getClinicalEmail() {
        return clinicalEmail;
    }

    public void setClinicalEmail(String clinicalEmail) {
        this.clinicalEmail = clinicalEmail;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getRegNumber() {
        return regNumber;
    }

    public void setRegNumber(String regNumber) {
        this.regNumber = regNumber;
    }

    public String getSpecialization() {
        return specialization;
    }

    public void setSpecialization(String specialization) {
        this.specialization = specialization;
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

    public String getHospitalStatus() {
        return hospitalStatus;
    }

    public void setHospitalStatus(String hospitalStatus) {
        this.hospitalStatus = hospitalStatus;
    }

    public DoctorStatus getStatus() {
        return status;
    }

    public void setStatus(DoctorStatus status) {
        this.status = status;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }

    public void setRegisteredAt(LocalDateTime registeredAt) {
        this.registeredAt = registeredAt;
    }

    public LocalDateTime getVerifiedAt() {
        return verifiedAt;
    }

    public void setVerifiedAt(LocalDateTime verifiedAt) {
        this.verifiedAt = verifiedAt;
    }
}
