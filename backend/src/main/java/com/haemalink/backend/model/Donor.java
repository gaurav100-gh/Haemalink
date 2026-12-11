package com.haemalink.backend.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "donors")
public class Donor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", unique = true)
    private Long userId;

    @Column(name = "actor_user_id")
    private Long actorUserId;

    @Column(nullable = false, unique = true, length = 32)
    private String donorReferenceId;

    @Column(nullable = false, length = 120)
    private String fullName;

    @Column(nullable = false, unique = true, length = 120)
    private String email;

    @Column(nullable = false, length = 30)
    private String phone;

    @Column(nullable = false)
    private Integer age;

    @Column(nullable = false, length = 20)
    private String gender;

    @Column(nullable = false, length = 10)
    private String bloodGroup;

    @Column(nullable = false, length = 80)
    private String city;

    @Column(nullable = false, length = 255)
    private String location;

    @Column(length = 60)
    private String lastDonated;

    @Column(nullable = false, length = 60)
    private String availabilityStatus;

    @Column(name = "availability_updated_at")
    private LocalDateTime availabilityUpdatedAt;

    /**
     * Medical verification state. Defaults to UNVERIFIED and is only changed by
     * an explicit decision from a medically verified doctor.
     */
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DonorMedicalStatus medicalStatus = DonorMedicalStatus.UNVERIFIED;

    @Column(name = "medical_reviewed_by")
    private Long medicalReviewedBy;

    private LocalDateTime medicalReviewedAt;

    /** Internal clinical notes. Never returned by a public endpoint. */
    @Column(length = 500)
    private String medicalNotes;

    @Column(nullable = false)
    private Boolean consentAgreed;

    @Column(nullable = false)
    private LocalDateTime registeredAt;

    public Donor() {
    }

    @PrePersist
    protected void onCreate() {
        if (this.registeredAt == null) {
            this.registeredAt = LocalDateTime.now();
        }
        if (this.donorReferenceId == null || this.donorReferenceId.trim().isEmpty()) {
            this.donorReferenceId = "DNR-" + (1000 + (int) (Math.random() * 9000));
        }
        if (this.availabilityStatus == null || this.availabilityStatus.trim().isEmpty()) {
            this.availabilityStatus = "Available Now";
        }
        if (this.medicalStatus == null) {
            this.medicalStatus = DonorMedicalStatus.UNVERIFIED;
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public Long getActorUserId() {
        return actorUserId;
    }

    public void setActorUserId(Long actorUserId) {
        this.actorUserId = actorUserId;
    }

    public String getDonorReferenceId() {
        return donorReferenceId;
    }

    public void setDonorReferenceId(String donorReferenceId) {
        this.donorReferenceId = donorReferenceId;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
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

    public String getBloodGroup() {
        return bloodGroup;
    }

    public void setBloodGroup(String bloodGroup) {
        this.bloodGroup = bloodGroup;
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

    public LocalDateTime getAvailabilityUpdatedAt() {
        return availabilityUpdatedAt;
    }

    public void setAvailabilityUpdatedAt(LocalDateTime availabilityUpdatedAt) {
        this.availabilityUpdatedAt = availabilityUpdatedAt;
    }

    public DonorMedicalStatus getMedicalStatus() {
        return medicalStatus;
    }

    public void setMedicalStatus(DonorMedicalStatus medicalStatus) {
        this.medicalStatus = medicalStatus;
    }

    public Long getMedicalReviewedBy() {
        return medicalReviewedBy;
    }

    public void setMedicalReviewedBy(Long medicalReviewedBy) {
        this.medicalReviewedBy = medicalReviewedBy;
    }

    public LocalDateTime getMedicalReviewedAt() {
        return medicalReviewedAt;
    }

    public void setMedicalReviewedAt(LocalDateTime medicalReviewedAt) {
        this.medicalReviewedAt = medicalReviewedAt;
    }

    public String getMedicalNotes() {
        return medicalNotes;
    }

    public void setMedicalNotes(String medicalNotes) {
        this.medicalNotes = medicalNotes;
    }

    /** A donor is only medically verified when a doctor explicitly approved them. */
    public boolean isMedicallyApproved() {
        return this.medicalStatus == DonorMedicalStatus.APPROVED;
    }

    public Boolean getConsentAgreed() {
        return consentAgreed;
    }

    public void setConsentAgreed(Boolean consentAgreed) {
        this.consentAgreed = consentAgreed;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }

    public void setRegisteredAt(LocalDateTime registeredAt) {
        this.registeredAt = registeredAt;
    }

    // Helper for frontend compatibility (e.g. "Rahul S.")
    public String getDisplayName() {
        if (fullName == null || fullName.trim().isEmpty()) {
            return "Anonymous Donor";
        }
        String[] parts = fullName.trim().split("\\s+");
        if (parts.length == 1) {
            return parts[0];
        }
        return parts[0] + " " + parts[1].charAt(0) + ".";
    }
}
