import type { Template } from '#src/lib/env/template/definitions.js';

export const fgaTradeoffs: Template = {
  resources: [
    {
      key: 'visit',
      name: 'Visit',
      description: 'Visit',
      actions: { read: { name: 'Read' } },
      attributes: {
        appointment_id: { type: 'string', description: 'Appointment' },
        concealed: { type: 'bool', description: 'Concealed' },
        diagnosis: { type: 'array', description: 'Diagnosis' },
        practitioner_id: { type: 'string', description: 'Practitioner' },
      },
    },
    {
      key: 'diagnosis',
      name: 'Diagnosis',
      description: 'Diagnosis',
      actions: { read: { name: 'Read' } },
      attributes: { concealment: { type: 'bool', description: 'Concealment' } },
    },
    {
      key: 'practitioner',
      name: 'Practitioner',
      description: 'Practitioner',
      actions: { read: { name: 'Read' } },
      attributes: { is_advertised: { type: 'bool', description: 'Advertised' } },
    },
    {
      key: 'bool_mark',
      name: 'Bool Mark',
      description: 'Bool Mark',
      actions: { read: { name: 'Read' } },
      attributes: { mark: { type: 'bool', description: 'Mark' } },
    },
  ],
  userAttributes: [],
  roles: [{ key: 'user', name: 'User', description: 'Application user', permissions: [] }],
  resourceRoles: [
    { key: 'allowed_user', name: 'Allowed User', permissions: [], resource: 'bool_mark' },
    { key: 'visit_user', name: 'Allowed Visit User', permissions: ['read'], resource: 'visit' },
    {
      key: 'diagnosis_user',
      name: 'Allowed Diagnosis User',
      permissions: [],
      resource: 'diagnosis',
    },
    {
      key: 'practitioner_user',
      name: 'Allowed Practitioner User',
      permissions: [],
      resource: 'practitioner',
    },
    {
      key: 'diagnosis_visit_user',
      name: 'Allowed Diagnosis and Visit User',
      permissions: ['read'],
      resource: 'visit',
    },
    {
      key: 'practitioner_visit_user',
      name: 'Allowed Practitioner and Visit User',
      permissions: ['read'],
      resource: 'visit',
    },
  ],
  relations: [
    {
      key: 'non_concealed_visit',
      name: 'Visit in not concealed',
      subject_resource: 'bool_mark',
      resource: 'visit',
    },
    {
      key: 'non_concealed_diagnosis',
      name: 'Diagnosis in not concealed',
      subject_resource: 'bool_mark',
      resource: 'diagnosis',
    },
    {
      key: 'advertised_practitioner',
      name: 'Practitioner is advertised',
      subject_resource: 'bool_mark',
      resource: 'practitioner',
    },
    { key: 'part', name: "Visit's Diagnosis", subject_resource: 'diagnosis', resource: 'visit' },
    {
      key: 'owner',
      name: "Visit's Practitioner",
      subject_resource: 'practitioner',
      resource: 'visit',
    },
  ],
  derivations: [
    {
      on_resource: 'bool_mark',
      resource: 'visit',
      role: 'allowed_user',
      to_role: 'visit_user',
      linked_by_relation: 'non_concealed_visit',
      when: { no_direct_roles_on_object: false },
    },
    {
      on_resource: 'bool_mark',
      resource: 'diagnosis',
      role: 'allowed_user',
      to_role: 'diagnosis_user',
      linked_by_relation: 'non_concealed_diagnosis',
      when: { no_direct_roles_on_object: false },
    },
    {
      on_resource: 'bool_mark',
      resource: 'practitioner',
      role: 'allowed_user',
      to_role: 'practitioner_user',
      linked_by_relation: 'advertised_practitioner',
      when: { no_direct_roles_on_object: false },
    },
    {
      on_resource: 'diagnosis',
      resource: 'visit',
      role: 'diagnosis_user',
      to_role: 'diagnosis_visit_user',
      linked_by_relation: 'part',
      when: { no_direct_roles_on_object: false },
    },
    {
      on_resource: 'practitioner',
      resource: 'visit',
      role: 'practitioner_user',
      to_role: 'practitioner_visit_user',
      linked_by_relation: 'owner',
      when: { no_direct_roles_on_object: false },
    },
  ],
  sets: [
    {
      key: 'non_consealed_diagnosis',
      name: 'Non Concealed Diagnosis',
      resource: 'diagnosis',
      type: 'resourceset',
      conditions: { allOf: [{ allOf: [{ 'resource.concealment': { equals: false } }] }] },
    },
    {
      key: 'non_consealed_visit',
      name: 'Non Concealed Visit',
      resource: 'visit',
      type: 'resourceset',
      conditions: {
        allOf: [
          {
            allOf: [
              { 'resource.concealed': { equals: false } },
              { 'resource.appointment_id': { 'not-equals': '' } },
            ],
          },
        ],
      },
    },
    {
      key: 'advertised_practitioner',
      name: 'Advertised Practitioner',
      resource: 'practitioner',
      type: 'resourceset',
      conditions: { allOf: [{ allOf: [{ 'resource.is_advertised': { equals: true } }] }] },
    },
    {
      key: 'allowed_visit',
      name: 'Allowed Visit',
      resource: 'visit',
      type: 'resourceset',
      conditions: {
        allOf: [
          { 'resource.concealed': { equals: false } },
          {
            'resource.practitioner_id': {
              object_match: {
                fk_resource_type: 'practitioner',
                match: { is_advertised: { equals: true } },
              },
            },
          },
          {
            'resource.diagnosis': {
              all_match: {
                fk_resource_type: 'diagnosis',
                match: { concealment: { equals: false } },
              },
            },
          },
        ],
      },
    },
  ],
  rules: [
    {
      permission: 'diagnosis:read',
      resource_set: 'non_consealed_diagnosis',
      user_set: 'user',
      is_role: true,
      is_resource: false,
    },
    {
      permission: 'visit:read',
      resource_set: 'non_consealed_visit',
      user_set: 'user',
      is_role: true,
      is_resource: false,
    },
    {
      permission: 'practitioner:read',
      resource_set: 'advertised_practitioner',
      user_set: 'user',
      is_role: true,
      is_resource: false,
    },
  ],
};
