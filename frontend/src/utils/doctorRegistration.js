/**
 * Pure helper utilities for Doctor Registration & Approved Hospital Affiliation validation.
 */

export function filterApprovedHospitals(rawHospitals) {
  if (!Array.isArray(rawHospitals)) return [];
  return rawHospitals.filter((h) => (
    h &&
    h.id != null &&
    Number.isInteger(Number(h.id)) &&
    Number(h.id) > 0 &&
    (h.status === undefined || h.status === 'APPROVED')
  ));
}

export function getDoctorRegistrationAvailability({
  approvedHospitals,
  isLoadingHospitals,
  hospitalsError,
}) {
  const list = Array.isArray(approvedHospitals) ? approvedHospitals : [];
  if (isLoadingHospitals) {
    return {
      hasApprovedHospitals: false,
      canSubmit: false,
      emptyStateMessage: null,
    };
  }
  if (hospitalsError) {
    return {
      hasApprovedHospitals: false,
      canSubmit: false,
      emptyStateMessage: null,
    };
  }
  if (list.length === 0) {
    return {
      hasApprovedHospitals: false,
      canSubmit: false,
      emptyStateMessage:
        'No approved hospitals are currently available. Doctors can only register under an institution that has already been approved by a Super Administrator.',
    };
  }
  return {
    hasApprovedHospitals: true,
    canSubmit: true,
    emptyStateMessage: null,
  };
}

export function validateDoctorField(name, value, formData = {}, approvedHospitals = []) {
  switch (name) {
    case 'username': {
      const trimmed = (value || '').trim();
      if (!trimmed) return 'Portal username is required';
      if (trimmed.length < 3 || trimmed.length > 50) {
        return 'Username must be between 3 and 50 characters';
      }
      return '';
    }
    case 'email': {
      const trimmed = (value || '').trim();
      if (!trimmed) return 'Official clinical email is required';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return 'Please enter a valid email address';
      }
      return '';
    }
    case 'password': {
      const raw = value || '';
      if (!raw) return 'Password is required';
      if (raw.length < 8 || raw.length > 100) {
        return 'Password must be at least 8 characters';
      }
      return '';
    }
    case 'confirmPassword': {
      const raw = value || '';
      if (!raw) return 'Please confirm your password';
      if (raw !== (formData.password || '')) {
        return 'Passwords do not match';
      }
      return '';
    }
    case 'fullName': {
      const trimmed = (value || '').trim();
      if (!trimmed) return 'Doctor full name is required';
      if (trimmed.length < 3 || trimmed.length > 120) {
        return 'Doctor name must be between 3 and 120 characters';
      }
      return '';
    }
    case 'phone': {
      const trimmed = (value || '').trim();
      if (!trimmed) return 'Contact phone number is required';
      if (!/^\+?[0-9\s-]{10,15}$/.test(trimmed)) {
        return 'Enter a valid telephone number (10-15 digits)';
      }
      return '';
    }
    case 'regNumber': {
      const trimmed = (value || '').trim();
      if (!trimmed) return 'Medical council registration number is required';
      if (trimmed.length > 80) {
        return 'Medical registration number is too long';
      }
      return '';
    }
    case 'specialization': {
      const trimmed = (value || '').trim();
      if (!trimmed) return 'Clinical specialization is required';
      if (trimmed.length > 120) {
        return 'Specialization is too long';
      }
      return '';
    }
    case 'hospitalId': {
      const trimmed = value == null ? '' : String(value).trim();
      if (!trimmed) return 'Affiliated approved hospital is required';
      if (!/^[1-9][0-9]*$/.test(trimmed)) {
        return 'Select a valid approved hospital';
      }
      if (
        Array.isArray(approvedHospitals) &&
        approvedHospitals.length > 0 &&
        !approvedHospitals.some((h) => String(h.id) === trimmed)
      ) {
        return 'Doctors can only register under an approved hospital';
      }
      return '';
    }
    default:
      return '';
  }
}

export function validateDoctorRegistrationForm(formData, approvedHospitals = []) {
  const fields = [
    'username',
    'password',
    'confirmPassword',
    'fullName',
    'email',
    'phone',
    'regNumber',
    'specialization',
    'hospitalId',
  ];
  const errors = {};
  const touched = {};
  for (const field of fields) {
    touched[field] = true;
    const err = validateDoctorField(field, formData?.[field], formData, approvedHospitals);
    if (err) {
      errors[field] = err;
    }
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    touched,
  };
}
