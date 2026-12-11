/**
 * Hematological Blood Compatibility Rules Engine for HaemaLink.
 * Evaluates Red Blood Cell (Packed RBC) and Plasma compatibility
 * based on ABO carbohydrate antigens and Rh(D) protein antigens.
 */

export type BloodGroup = 'O-' | 'O+' | 'A-' | 'A+' | 'B-' | 'B+' | 'AB-' | 'AB+';

export interface CompatibilityReport {
  bloodGroup: BloodGroup;
  component: 'RBC' | 'PLASMA';
  componentDescription: string;
  supportedComponents: string[];
  canDonateTo: BloodGroup[];
  canReceiveFrom: BloodGroup[];
  isUniversalDonor: boolean;
  isUniversalRecipient: boolean;
  clinicalNotes: string[];
  clinicalDecisionDisclaimer: string;
}

const SUPPORTED_COMPONENTS = [
  'RBC (Packed Red Blood Cells / Erythrocytes)',
  'PLASMA (Fresh Frozen Plasma / FFP)',
];

const CLINICAL_DISCLAIMER =
  'CLINICAL DECISION SUPPORT NOTICE: This reference is provided for informational and clinical decision-support purposes only. It does NOT constitute an autonomous clinical order or transfusion prescription. In vivo blood transfusion strictly requires mandatory bedside cross-matching, atypical antibody screening, and written clinical order by an authorized, licensed physician.';

const RBC_CAN_DONATE_TO: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

const RBC_CAN_RECEIVE_FROM: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

const PLASMA_CAN_DONATE_TO: Record<BloodGroup, BloodGroup[]> = {
  'AB+': ['AB+', 'AB-'],
  'AB-': ['AB+', 'AB-'],
  'A+': ['A+', 'A-', 'AB+', 'AB-'],
  'A-': ['A+', 'A-', 'AB+', 'AB-'],
  'B+': ['B+', 'B-', 'AB+', 'AB-'],
  'B-': ['B+', 'B-', 'AB+', 'AB-'],
  'O+': ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'],
  'O-': ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'],
};

const PLASMA_CAN_RECEIVE_FROM: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A-', 'A+', 'AB-', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B-', 'B+', 'AB-', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB-', 'AB+'],
};

export function evaluateCompatibility(bloodGroup: BloodGroup, component: 'RBC' | 'PLASMA' = 'RBC'): CompatibilityReport {
  if (component === 'PLASMA') {
    return {
      bloodGroup,
      component: 'PLASMA',
      componentDescription: 'Fresh Frozen Plasma (FFP)',
      supportedComponents: SUPPORTED_COMPONENTS,
      canDonateTo: PLASMA_CAN_DONATE_TO[bloodGroup],
      canReceiveFrom: PLASMA_CAN_RECEIVE_FROM[bloodGroup],
      isUniversalDonor: bloodGroup === 'AB+' || bloodGroup === 'AB-',
      isUniversalRecipient: bloodGroup === 'O+' || bloodGroup === 'O-',
      clinicalNotes: [
        'Plasma rules are inverted relative to red blood cells because plasma contains antibodies against absent antigens.',
        bloodGroup.startsWith('AB')
          ? 'Group AB plasma contains no anti-A or anti-B antibodies, making it the universal plasma donor.'
          : 'Plasma transfusions must not contain antibodies reactive against recipient red cell antigens.',
      ],
      clinicalDecisionDisclaimer: CLINICAL_DISCLAIMER,
    };
  }

  return {
    bloodGroup,
    component: 'RBC',
    componentDescription: 'Packed Red Blood Cells (PRBC / Erythrocytes)',
    supportedComponents: SUPPORTED_COMPONENTS,
    canDonateTo: RBC_CAN_DONATE_TO[bloodGroup],
    canReceiveFrom: RBC_CAN_RECEIVE_FROM[bloodGroup],
    isUniversalDonor: bloodGroup === 'O-',
    isUniversalRecipient: bloodGroup === 'AB+',
    clinicalNotes: [
      bloodGroup === 'O-'
        ? 'O-Negative erythrocytes have neither A, B, nor Rh(D) antigens; standard of care for acute uncrossmatched emergency resuscitation.'
        : bloodGroup === 'AB+'
        ? 'AB-Positive patients have A, B, and Rh antigens and lack anti-A, anti-B, or anti-D antibodies; can receive RBCs from all blood groups.'
        : 'Recipients must never receive donor erythrocytes containing antigens to which recipient plasma antibodies exist.',
      bloodGroup.endsWith('-')
        ? 'Rh-negative individuals should receive Rh-negative blood to prevent anti-D alloimmunization.'
        : 'Rh-positive individuals can safely receive both Rh-positive and Rh-negative compatible units.',
    ],
    clinicalDecisionDisclaimer: CLINICAL_DISCLAIMER,
  };
}
