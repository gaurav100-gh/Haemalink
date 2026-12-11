package com.haemalink.backend.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "hospitals")
public class Hospital {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", unique = true)
    private Long userId;

    @Column(nullable = false, unique = true, length = 32)
    private String hospitalReferenceId;

    @Column(nullable = false, length = 150)
    private String hospitalName;

    // Clinical establishment registration / license number is the natural unique key.
    @Column(nullable = false, unique = true, length = 80)
    private String regNumber;

    @Column(nullable = false, length = 120)
    private String email;

    @Column(nullable = false, length = 30)
    private String phone;

    @Column(nullable = false, length = 255)
    private String address;

    @Column(nullable = false, length = 80)
    private String city;

    @Column(nullable = false, length = 120)
    private String contactPerson;

    @Column(nullable = false, length = 100)
    private String hospitalType;

    @Column(nullable = false)
    private Boolean bloodBankAvailable;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private HospitalStatus status = HospitalStatus.PENDING;

    @Column(name = "reviewed_at")
    private LocalDateTime reviewedAt;

    @Column(name = "reviewer_notes", length = 500)
    private String reviewerNotes;

    @Column(nullable = false)
    private LocalDateTime registeredAt;

    public Hospital() {
    }

    @PrePersist
    protected void onCreate() {
        if (this.registeredAt == null) {
            this.registeredAt = LocalDateTime.now();
        }
        if (this.hospitalReferenceId == null || this.hospitalReferenceId.trim().isEmpty()) {
            this.hospitalReferenceId = "HOSP-" + (1000 + (int) (Math.random() * 9000));
        }
        if (this.bloodBankAvailable == null) {
            this.bloodBankAvailable = true;
        }
        if (this.status == null) {
            this.status = HospitalStatus.PENDING;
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

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }

    public void setRegisteredAt(LocalDateTime registeredAt) {
        this.registeredAt = registeredAt;
    }
}
