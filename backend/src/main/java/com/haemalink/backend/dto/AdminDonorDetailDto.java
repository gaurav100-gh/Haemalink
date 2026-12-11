package com.haemalink.backend.dto;

import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.DonorMedicalStatus;

import java.time.LocalDateTime;

public class AdminDonorDetailDto {

    private String donorReferenceId;
    private String fullName;
    private String displayName;
    private String bloodGroup;
    private String city;
    private String location;
    private Integer age;
    private String gender;
    private String lastDonated;
    private String availabilityStatus;
    private DonorMedicalStatus medicalStatus;
    private Long medicalReviewedBy;
    private LocalDateTime medicalReviewedAt;
    private String medicalNotes;
    private LocalDateTime registeredAt;

    private boolean contactRevealed;
    private String phone;
    private String email;

    public static AdminDonorDetailDto from(Donor donor, boolean revealContact) {
        AdminDonorDetailDto dto = new AdminDonorDetailDto();
        dto.donorReferenceId = donor.getDonorReferenceId();
        dto.fullName = donor.getFullName();
        dto.displayName = donor.getDisplayName();
        dto.bloodGroup = donor.getBloodGroup();
        dto.city = donor.getCity();
        dto.location = donor.getLocation();
        dto.age = donor.getAge();
        dto.gender = donor.getGender();
        dto.lastDonated = donor.getLastDonated();
        dto.availabilityStatus = donor.getAvailabilityStatus();
        dto.medicalStatus = donor.getMedicalStatus();
        dto.medicalReviewedBy = donor.getMedicalReviewedBy();
        dto.medicalReviewedAt = donor.getMedicalReviewedAt();
        dto.medicalNotes = donor.getMedicalNotes();
        dto.registeredAt = donor.getRegisteredAt();
        dto.contactRevealed = revealContact;

        if (revealContact) {
            dto.phone = donor.getPhone();
            dto.email = donor.getEmail();
        } else {
            dto.phone = maskPhone(donor.getPhone());
            dto.email = maskEmail(donor.getEmail());
        }
        return dto;
    }

    private static String maskPhone(String phone) {
        if (phone == null || phone.length() < 4) return "••••••••••";
        return phone.substring(0, Math.min(3, phone.length())) + "••••••" + phone.substring(Math.max(phone.length() - 2, 0));
    }

    private static String maskEmail(String email) {
        if (email == null || !email.contains("@")) return "•••••@••••.•••";
        int atIdx = email.indexOf('@');
        String name = email.substring(0, atIdx);
        String domain = email.substring(atIdx);
        if (name.length() <= 2) {
            return name.charAt(0) + "•••" + domain;
        }
        return name.charAt(0) + "•••" + name.charAt(name.length() - 1) + domain;
    }

    public String getDonorReferenceId() {
        return donorReferenceId;
    }

    public String getFullName() {
        return fullName;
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

    public Integer getAge() {
        return age;
    }

    public String getGender() {
        return gender;
    }

    public String getLastDonated() {
        return lastDonated;
    }

    public String getAvailabilityStatus() {
        return availabilityStatus;
    }

    public DonorMedicalStatus getMedicalStatus() {
        return medicalStatus;
    }

    public Long getMedicalReviewedBy() {
        return medicalReviewedBy;
    }

    public LocalDateTime getMedicalReviewedAt() {
        return medicalReviewedAt;
    }

    public String getMedicalNotes() {
        return medicalNotes;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }

    public boolean isContactRevealed() {
        return contactRevealed;
    }

    public String getPhone() {
        return phone;
    }

    public String getEmail() {
        return email;
    }
}
