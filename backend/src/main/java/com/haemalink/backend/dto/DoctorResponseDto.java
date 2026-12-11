package com.haemalink.backend.dto;

import com.haemalink.backend.model.Doctor;
import com.haemalink.backend.model.DoctorStatus;

import java.time.LocalDateTime;

/**
 * Doctor projection. Only reachable through admin-key protected endpoints,
 * never from a public donor endpoint.
 */
public class DoctorResponseDto {

    private String doctorReferenceId;
    private String fullName;
    private String email;
    private String phone;
    private String regNumber;
    private String specialization;
    private Long hospitalId;
    private DoctorStatus status;
    private LocalDateTime registeredAt;
    private LocalDateTime verifiedAt;

    public DoctorResponseDto() {
    }

    public static DoctorResponseDto from(Doctor doctor) {
        DoctorResponseDto dto = new DoctorResponseDto();
        dto.doctorReferenceId = doctor.getDoctorReferenceId();
        dto.fullName = doctor.getFullName();
        dto.email = doctor.getEmail();
        dto.phone = doctor.getPhone();
        dto.regNumber = doctor.getRegNumber();
        dto.specialization = doctor.getSpecialization();
        dto.hospitalId = doctor.getHospitalId();
        dto.status = doctor.getStatus();
        dto.registeredAt = doctor.getRegisteredAt();
        dto.verifiedAt = doctor.getVerifiedAt();
        return dto;
    }

    public String getDoctorReferenceId() {
        return doctorReferenceId;
    }

    public String getFullName() {
        return fullName;
    }

    public String getEmail() {
        return email;
    }

    public String getPhone() {
        return phone;
    }

    public String getRegNumber() {
        return regNumber;
    }

    public String getSpecialization() {
        return specialization;
    }

    public Long getHospitalId() {
        return hospitalId;
    }

    public DoctorStatus getStatus() {
        return status;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }

    public LocalDateTime getVerifiedAt() {
        return verifiedAt;
    }
}
