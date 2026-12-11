package com.haemalink.backend.support;

import com.haemalink.backend.model.Donor;

import java.util.UUID;

/**
 * Builds unsaved donor rows for tests without going through the public
 * registration endpoint, so unique-email collisions cannot occur.
 */
public final class TestDonors {

    private TestDonors() {
    }

    public static Donor newDonor(String availabilityStatus) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);

        Donor donor = new Donor();
        donor.setDonorReferenceId("DNR-TEST-" + suffix);
        donor.setFullName("Test Donor " + suffix);
        donor.setEmail("donor." + suffix + "@haemalink-test.org");
        donor.setPhone("+91 90000 00000");
        donor.setAge(30);
        donor.setGender("Female");
        donor.setBloodGroup("O+");
        donor.setCity("Mumbai");
        donor.setLocation("Test Lane " + suffix);
        donor.setLastDonated(null);
        donor.setAvailabilityStatus(availabilityStatus);
        donor.setConsentAgreed(true);
        return donor;
    }
}
