package com.haemalink.backend.service;

import com.haemalink.backend.exception.DonorOtpDeliveryException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Standard simulated delivery implementation for HaemaLink OTP verification.
 * In development and automated test environments, this provider processes dispatch
 * requests without third-party SMS/SMTP hardware gateways.
 *
 * <p>In production environments, simulated delivery is strictly disabled unless
 * explicitly enabled via {@code haemalink.otp.delivery.enabled=true}. Attempting
 * to use simulated delivery in production will result in an immediate rejection.</p>
 */
@Service
public class SimulatedDonorOtpDeliveryService implements DonorOtpDeliveryService {

    private static final Logger log = LoggerFactory.getLogger(SimulatedDonorOtpDeliveryService.class);

    private final String env;
    private final boolean deliveryEnabled;
    private final String provider;

    // Test hook strictly for simulating network/gateway delivery failures
    private final AtomicBoolean simulateDeliveryFailure = new AtomicBoolean(false);

    @org.springframework.beans.factory.annotation.Autowired
    public SimulatedDonorOtpDeliveryService(
            @Value("${haemalink.otp.delivery.env:${HAEMALINK_OTP_ENV:${HAEMALINK_APP_ENV:${HAEMALINK_CSP_ENV:prod}}}}") String env,
            @Value("${haemalink.otp.delivery.enabled:${HAEMALINK_OTP_DELIVERY_ENABLED:false}}") boolean deliveryEnabled,
            @Value("${haemalink.otp.delivery.provider:${HAEMALINK_OTP_DELIVERY_PROVIDER:simulated}}") String provider) {
        this.env = env == null ? "prod" : env.trim();
        this.deliveryEnabled = deliveryEnabled;
        this.provider = provider == null ? "simulated" : provider.trim();
    }

    public SimulatedDonorOtpDeliveryService(boolean deliveryEnabled, String provider) {
        this("prod", deliveryEnabled, provider);
    }

    public SimulatedDonorOtpDeliveryService() {
        this("prod", false, "simulated");
    }

    @Override
    public void deliverOtp(String destinationEmail, String destinationPhone, String rawOtp) {
        // 1. Reject unsupported provider names. Do not allow configuration to imply that Twilio, SendGrid, or AWS SES is integrated.
        if (!"simulated".equalsIgnoreCase(provider)) {
            throw new DonorOtpDeliveryException("Unsupported OTP delivery provider '" + provider +
                    "'. No provider implementation exists for '" + provider +
                    "'. Supported providers: [simulated]. Real SMS/email providers (e.g. Twilio, SendGrid, AWS SES) are not integrated.");
        }

        // 2. In production profile, reject simulated OTP delivery unconditionally, even when HAEMALINK_OTP_DELIVERY_ENABLED=true
        boolean isDevOrTest = "dev".equalsIgnoreCase(env) || "test".equalsIgnoreCase(env);
        if (!isDevOrTest) {
            throw new DonorOtpDeliveryException("Simulated OTP delivery is strictly forbidden in production. Real SMS/email provider is not configured.");
        }

        // 3. In development/testing, check whether delivery is enabled
        if (!deliveryEnabled) {
            throw new DonorOtpDeliveryException("Simulated OTP delivery is disabled. Real SMS/email provider is not configured.");
        }

        if (simulateDeliveryFailure.get()) {
            throw new DonorOtpDeliveryException("External gateway delivery failure: failed to dispatch OTP to destination.");
        }

        // For security, rawOtp is NEVER printed in logs.
        log.info("OTP delivery successfully processed for registered destination: email=[PROTECTED], phone=[PROTECTED]");
    }

    public void setSimulateDeliveryFailure(boolean failure) {
        this.simulateDeliveryFailure.set(failure);
    }

    public boolean isDeliveryEnabled() {
        return deliveryEnabled;
    }
}
