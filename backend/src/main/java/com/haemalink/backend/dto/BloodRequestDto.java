package com.haemalink.backend.dto;

import jakarta.validation.constraints.*;

public class BloodRequestDto {

    @NotBlank(message = "Patient identifier or case code is required")
    @Size(min = 2, message = "Patient identifier must be at least 2 characters")
    private String patientName;

    @NotBlank(message = "Blood group is required")
    private String bloodGroup;

    @NotNull(message = "Units required is mandatory")
    @Min(value = 1, message = "Units must be between 1 and 20")
    @Max(value = 20, message = "Units must be between 1 and 20")
    private Integer unitsRequired;

    @NotBlank(message = "Hospital or medical center name is required")
    private String hospitalName;

    @NotBlank(message = "City is required")
    private String city;

    @NotBlank(message = "Hospital branch, ward, or locality is required")
    private String location;

    @NotBlank(message = "Attending doctor or coordinator contact number is required")
    @Pattern(regexp = "^\\+?[0-9\\s-]{10,15}$", message = "Enter a valid 10-digit telephone number")
    private String contactNumber;

    @NotBlank(message = "Required by date is mandatory for triage scheduling")
    private String requiredDate;

    @NotBlank(message = "Priority is required")
    private String priority;

    private String notes;

    public BloodRequestDto() {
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
}
