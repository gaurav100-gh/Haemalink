package com.haemalink.backend.hitl;

import com.haemalink.backend.dto.AdminDonorRevealRequestDto;
import com.haemalink.backend.dto.hitl.HitlTicketCreateRequestDto;
import com.haemalink.backend.dto.hitl.HitlTicketResponseDto;
import com.haemalink.backend.model.Donor;
import com.haemalink.backend.model.Role;
import com.haemalink.backend.model.User;
import com.haemalink.backend.repository.DonorRepository;
import com.haemalink.backend.repository.RoleRepository;
import com.haemalink.backend.repository.UserRepository;
import com.haemalink.backend.security.UserPrincipal;
import com.haemalink.backend.service.AdminDonorService;
import com.haemalink.backend.service.DonorRevealJustificationValidator;
import com.haemalink.backend.service.HitlTicketService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
public class DonorRevealJustificationSecurityTest {

    @Autowired
    private HitlTicketService ticketService;

    @Autowired
    private AdminDonorService adminDonorService;

    @Autowired
    private DonorRepository donorRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    private UserPrincipal adminPrincipal;
    private Donor testDonor;

    @BeforeEach
    void setUp() {
        Role adminRole = roleRepository.findByName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(new Role("ROLE_ADMIN")));

        User adminUser = new User();
        adminUser.setUsername("justif_admin_" + UUID.randomUUID().toString().substring(0, 6));
        adminUser.setEmail(adminUser.getUsername() + "@haemalink.org");
        adminUser.setPasswordHash("$2a$12$e8Y.jE8q8f1M8a7Y4H0Q0O1L1m8K8u8j8w8a8s8d8f8g8h8j8k8l8");
        adminUser.setEnabled(true);
        adminUser.setLocked(false);
        adminUser.setPasswordChangeRequired(false);
        adminUser.getRoles().add(adminRole);
        adminUser = userRepository.save(adminUser);

        adminPrincipal = new UserPrincipal(
                adminUser.getId(), adminUser.getUsername(), adminUser.getEmail(), "pwd", "Justification Admin",
                true, true, false, List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );

        testDonor = new Donor();
        testDonor.setDonorReferenceId("DNR-SEC-" + UUID.randomUUID().toString().substring(0, 6));
        testDonor.setFullName("Confidential Donor");
        testDonor.setEmail("private.donor." + UUID.randomUUID().toString().substring(0, 6) + "@domain.com");
        testDonor.setPhone("+919123456789");
        testDonor.setGender("Male");
        testDonor.setBloodGroup("O-");
        testDonor.setAge(30);
        testDonor.setCity("Mumbai");
        testDonor.setLocation("Andheri West");
        testDonor.setAvailabilityStatus("Available Now");
        testDonor.setConsentAgreed(true);
        testDonor = donorRepository.save(testDonor);
    }

    @Test
    @DisplayName("Validator: Clean operational justifications and structured codes are accepted")
    void testAcceptsCleanOperationalJustifications() {
        DonorRevealJustificationValidator.validateJustification("EMERGENCY_DISPATCH: Urgent trauma unit fulfillment");
        DonorRevealJustificationValidator.validateJustification("RARE_BLOOD_MATCH: Direct outreach for Bombay blood group request");
        DonorRevealJustificationValidator.validateJustification("Emergency outreach for rare blood unit match for surgery on 2026-11-28");
        DonorRevealJustificationValidator.validateJustification("Adverse transfusion reaction contact tracing for batch BATCH-1001");
        DonorRevealJustificationValidator.validateJustification("Scheduled apheresis appointment confirmation for patient care");
    }

    @Test
    @DisplayName("Validator: Phone numbers in justification are rejected and not echoed in exception")
    void testRejectsPhoneNumbersInJustification() {
        String phoneInput = "Please call donor at 9876543210 urgently for dispatch";
        assertThatThrownBy(() -> DonorRevealJustificationValidator.validateJustification(phoneInput))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Justification contains a phone number or numeric contact sequence. Submitting personal contact details in justification is strictly prohibited.")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("9876543210"));

        String formattedPhone = "Emergency dispatch with phone +1-555-123-4567";
        assertThatThrownBy(() -> DonorRevealJustificationValidator.validateJustification(formattedPhone))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Justification contains a phone number or numeric contact sequence. Submitting personal contact details in justification is strictly prohibited.")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("555-123-4567"));
    }

    @Test
    @DisplayName("Validator: Email addresses in justification are rejected and not echoed in exception")
    void testRejectsEmailInJustification() {
        String emailInput = "Contact donor via donor.emergency@private-mail.org immediately";
        assertThatThrownBy(() -> DonorRevealJustificationValidator.validateJustification(emailInput))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Justification contains an email address. Submitting personal contact details in justification is strictly prohibited.")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("donor.emergency@private-mail.org"));
    }

    @Test
    @DisplayName("Validator: Credentials, tokens, and OTP codes in justification are rejected")
    void testRejectsCredentialsAndOtp() {
        String otpInput = "Operator authorization code is otp: 839201 for unmasking";
        assertThatThrownBy(() -> DonorRevealJustificationValidator.validateJustification(otpInput))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Justification contains credentials, tokens, or security codes. Storing authentication secrets in justification is strictly prohibited.")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("839201"));

        String bearerInput = "Authorized using bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc";
        assertThatThrownBy(() -> DonorRevealJustificationValidator.validateJustification(bearerInput))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Justification contains credentials, tokens, or security codes. Storing authentication secrets in justification is strictly prohibited.");
    }

    @Test
    @DisplayName("Validator: Confidential medical notes and sensitive diagnoses are rejected")
    void testRejectsMedicalDiagnosticNotes() {
        String hivInput = "Donor verification regarding HIV infection status";
        assertThatThrownBy(() -> DonorRevealJustificationValidator.validateJustification(hivInput))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Justification contains prohibited medical diagnostic terms or confidential health data. Diagnostic medical records must never be entered in justification.")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("HIV"));

        String diagnosisInput = "Contacting donor due to diagnosis: Hepatitis B reactivated";
        assertThatThrownBy(() -> DonorRevealJustificationValidator.validateJustification(diagnosisInput))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Justification contains prohibited medical diagnostic terms or confidential health data. Diagnostic medical records must never be entered in justification.")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("Hepatitis"));
    }

    @Test
    @DisplayName("Validator: Length boundaries (min 5, max 255) are strictly enforced")
    void testEnforcesLengthBoundaries() {
        assertThatThrownBy(() -> DonorRevealJustificationValidator.validateJustification("abc"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Justification must be between 5 and 255 characters.");

        String longReason = "A".repeat(256);
        assertThatThrownBy(() -> DonorRevealJustificationValidator.validateJustification(longReason))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Justification must be between 5 and 255 characters.")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain(longReason));
    }

    @Test
    @DisplayName("HITL Staging: TicketService rejects admin_reveal_donor_contact with embedded phone or email")
    void testTicketServiceRejectsSensitiveDataInStaging() {
        HitlTicketCreateRequestDto emailDto = new HitlTicketCreateRequestDto(
                "admin_reveal_donor_contact", "DONOR_REVEAL", testDonor.getDonorReferenceId(),
                "{\"donorReferenceId\":\"" + testDonor.getDonorReferenceId() + "\",\"reason\":\"Contact via donor@private.org\"}"
        );

        assertThatThrownBy(() -> ticketService.createTicket(adminPrincipal, emailDto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Submitting personal contact details in justification is strictly prohibited")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("donor@private.org"));

        HitlTicketCreateRequestDto phoneDto = new HitlTicketCreateRequestDto(
                "admin_reveal_donor_contact", "DONOR_REVEAL", testDonor.getDonorReferenceId(),
                "{\"donorReferenceId\":\"" + testDonor.getDonorReferenceId() + "\",\"reason\":\"Call on 9876543210 urgently\"}"
        );

        assertThatThrownBy(() -> ticketService.createTicket(adminPrincipal, phoneDto))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Submitting personal contact details in justification is strictly prohibited")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("9876543210"));
    }

    @Test
    @DisplayName("HITL Staging: Clean operational justification stages successfully")
    void testTicketServiceAcceptsValidOperationalJustification() {
        HitlTicketCreateRequestDto validDto = new HitlTicketCreateRequestDto(
                "admin_reveal_donor_contact", "DONOR_REVEAL", testDonor.getDonorReferenceId(),
                "{\"donorReferenceId\":\"" + testDonor.getDonorReferenceId() + "\",\"reason\":\"Emergency dispatch for rare O- unit\"}"
        );

        HitlTicketResponseDto staged = ticketService.createTicket(adminPrincipal, validDto);
        assertThat(staged).isNotNull();
        assertThat(staged.getStatus().name()).isEqualTo("PENDING");
        assertThat(staged.getToolName()).isEqualTo("admin_reveal_donor_contact");
    }

    @Test
    @DisplayName("AdminDonorService: Direct revealContact rejects embedded phone or email")
    void testAdminDonorServiceRejectsSensitiveDataDirectly() {
        AdminDonorRevealRequestDto badRequest = new AdminDonorRevealRequestDto();
        badRequest.setOperatorName("Super Admin");
        badRequest.setReason("Outreach to donor phone 9876543210");

        assertThatThrownBy(() -> adminDonorService.revealDonorContact(testDonor.getDonorReferenceId(), badRequest))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Submitting personal contact details in justification is strictly prohibited")
                .satisfies(ex -> assertThat(ex.getMessage()).doesNotContain("9876543210"));
    }

    @Test
    @DisplayName("AdminDonorService: Valid operational reveal records audit event with clean justification")
    void testAdminDonorServiceAcceptsValidReveal() {
        AdminDonorRevealRequestDto validRequest = new AdminDonorRevealRequestDto();
        validRequest.setOperatorName("Super Admin");
        validRequest.setReason("EMERGENCY_DISPATCH: Trauma patient acute transfusion");

        var result = adminDonorService.revealDonorContact(testDonor.getDonorReferenceId(), validRequest);
        assertThat(result).isNotNull();
        assertThat(result.getEmail()).isEqualTo(testDonor.getEmail());
        assertThat(result.getPhone()).isEqualTo(testDonor.getPhone());
    }
}
