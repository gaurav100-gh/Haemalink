package com.haemalink.backend.dto;

import com.haemalink.backend.model.BloodRequest;

import java.time.LocalDateTime;

/**
 * Public Data Transfer Object for emergency blood requests.
 * Excludes internal database foreign keys and administrative attribution
 * (such as actorUserId and hospitalId) while preserving all clinical,
 * operational, and triage attributes required by public and donor workflows.
 */
public class BloodRequestPublicDto {

    private Long id;
    private String ticketId;
    private String patientName;
    private String bloodGroup;
    private Integer unitsRequired;
    private String hospitalName;
    private String city;
    private String location;
    private String contactNumber;
    private String requiredDate;
    private String priority;
    private String notes;
    private String status;
    private LocalDateTime createdAt;

    public BloodRequestPublicDto() {
    }

    public BloodRequestPublicDto(Long id,
                                 String ticketId,
                                 String patientName,
                                 String bloodGroup,
                                 Integer unitsRequired,
                                 String hospitalName,
                                 String city,
                                 String location,
                                 String contactNumber,
                                 String requiredDate,
                                 String priority,
                                 String notes,
                                 String status,
                                 LocalDateTime createdAt) {
        this.id = id;
        this.ticketId = ticketId;
        this.patientName = patientName;
        this.bloodGroup = bloodGroup;
        this.unitsRequired = unitsRequired;
        this.hospitalName = hospitalName;
        this.city = city;
        this.location = location;
        this.contactNumber = contactNumber;
        this.requiredDate = requiredDate;
        this.priority = priority;
        this.notes = notes;
        this.status = status;
        this.createdAt = createdAt;
    }

    public static BloodRequestPublicDto from(BloodRequest entity) {
        if (entity == null) {
            return null;
        }
        return new BloodRequestPublicDto(
                entity.getId(),
                entity.getTicketId(),
                entity.getPatientName(),
                entity.getBloodGroup(),
                entity.getUnitsRequired(),
                entity.getHospitalName(),
                entity.getCity(),
                entity.getLocation(),
                entity.getContactNumber(),
                entity.getRequiredDate(),
                entity.getPriority(),
                entity.getNotes(),
                entity.getStatus(),
                entity.getCreatedAt()
        );
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTicketId() {
        return ticketId;
    }

    public void setTicketId(String ticketId) {
        this.ticketId = ticketId;
    }

    public String getPatientName() {
        return patientName;
    }

    public void setPatientName(String patientName) {
        this.patientName = patientName;
    }

    public String getBloodGroup() {
        return bloodGroup;
    }

    public void setBloodGroup(String bloodGroup) {
        this.bloodGroup = bloodGroup;
    }

    public Integer getUnitsRequired() {
        return unitsRequired;
    }

    public void setUnitsRequired(Integer unitsRequired) {
        this.unitsRequired = unitsRequired;
    }

    public String getHospitalName() {
        return hospitalName;
    }

    public void setHospitalName(String hospitalName) {
        this.hospitalName = hospitalName;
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

    public String getContactNumber() {
        return contactNumber;
    }

    public void setContactNumber(String contactNumber) {
        this.contactNumber = contactNumber;
    }

    public String getRequiredDate() {
        return requiredDate;
    }

    public void setRequiredDate(String requiredDate) {
        this.requiredDate = requiredDate;
    }

    public String getPriority() {
        return priority;
    }

    public void setPriority(String priority) {
        this.priority = priority;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
