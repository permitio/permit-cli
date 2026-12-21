import type { Template } from '#src/lib/env/template/definitions.js';

const sameDepartment = { 'resource.department': { equals: { ref: 'user.department' } } };
const enrolled = 'Courses_Where_Student_is_Enrolled_and_Same_Department';
const available = 'Courses_Where_Student_Can_Enroll';
const teaching = 'Courses_Matching_Teacher_Department';

export const lmsapp: Template = {
  resources: [
    {
      key: 'course',
      name: 'course',
      actions: {
        enroll: { name: 'enroll' },
        read: { name: 'read' },
        create: { name: 'create' },
        delete: { name: 'delete' },
      },
      attributes: {
        department: { type: 'string', description: 'Department' },
        studentIds: { type: 'array', description: 'Student IDs' },
        teacherId: { type: 'string', description: 'Teacher ID' },
      },
    },
  ],
  userAttributes: [
    { key: 'department', type: 'string' },
    { key: 'id', type: 'string' },
    { key: 'role', type: 'string', description: 'User role' },
  ],
  roles: [],
  resourceRoles: [],
  relations: [],
  derivations: [],
  sets: [
    {
      key: 'student',
      name: 'student',
      type: 'userset',
      conditions: { allOf: [{ 'user.role': { equals: 'student' } }] },
    },
    {
      key: 'teacher',
      name: 'teacher',
      type: 'userset',
      conditions: { allOf: [{ 'user.role': { equals: 'teacher' } }] },
    },
    {
      key: 'admin',
      name: 'admin',
      type: 'userset',
      conditions: { allOf: [{ 'user.role': { equals: 'admin' } }] },
    },
    {
      key: available,
      name: 'Courses Where Student Can Enroll',
      resource: 'course',
      type: 'resourceset',
      conditions: { allOf: [sameDepartment] },
    },
    {
      key: enrolled,
      name: 'Courses Where Student is Enrolled and Same Department',
      resource: 'course',
      type: 'resourceset',
      conditions: {
        allOf: [sameDepartment, { 'resource.studentIds': { array_contains: { ref: 'user.id' } } }],
      },
    },
    {
      key: teaching,
      name: 'Courses Matching Teacher Department',
      resource: 'course',
      type: 'resourceset',
      conditions: { allOf: [sameDepartment] },
    },
  ],
  rules: [
    {
      user_set: 'student',
      permission: 'course:read',
      resource_set: enrolled,
      is_role: false,
      is_resource: false,
    },
    {
      user_set: 'student',
      permission: 'course:enroll',
      resource_set: available,
      is_role: false,
      is_resource: false,
    },
    {
      user_set: 'teacher',
      permission: 'course:read',
      resource_set: teaching,
      is_role: false,
      is_resource: false,
    },
    {
      user_set: 'teacher',
      permission: 'course:create',
      resource_set: teaching,
      is_role: false,
      is_resource: false,
    },
  ],
};
