# CampusCare ER Diagram

The following diagram documents the database entities created by the migrations in
`supabase/migrations/`. Relationships shown with foreign-key lines are supported
by explicit SQL foreign keys; enum correlations and application workflow links
are not represented as database relationships.

```mermaid
erDiagram
  AUTH_USERS {
    uuid id PK
  }

  PROFILES {
    uuid id PK, FK
    text full_name
    text email
    text phone
    user_role role
    text college_id
    text department_or_hostel
    timestamptz created_at
  }

  DEPARTMENTS {
    uuid id PK
    text name UK
    boolean active
  }

  OFFICER_PROFILES {
    uuid id PK
    uuid profile_id FK, UK
    uuid department_id FK
    text designation
    text room_label
  }

  AVAILABILITY_SLOTS {
    uuid id PK
    uuid officer_id FK
    timestamptz slot_start
    timestamptz slot_end
    boolean is_booked
  }

  APPOINTMENTS {
    uuid id PK
    uuid patient_id FK
    uuid officer_id FK
    uuid slot_id FK, UK
    text reason_category
    text note
    appointment_status status
    timestamptz created_at
    timestamptz reminder_sent_at
    integer notification_revision
  }

  OPD_QUEUE_ENTRIES {
    uuid id PK
    uuid appointment_id FK, UK
    uuid patient_id FK
    uuid officer_id FK
    date queue_date
    integer token_number
    bigint queue_order
    queue_status status
    timestamptz checked_in_at
    timestamptz called_at
    timestamptz completed_at
  }

  OPD_TOKEN_COUNTERS {
    uuid officer_id PK, FK
    date queue_date PK
    integer last_token
  }

  CAMPUS_LOCATIONS {
    uuid id PK
    text name UK
    text zone
    double_precision latitude
    double_precision longitude
  }

  RESPONDER_DUTY {
    uuid id PK
    uuid responder_id FK
    timestamptz shift_start
    timestamptz shift_end
    integer priority_order
  }

  INCIDENTS {
    uuid id PK
    uuid reporter_id FK
    incident_type type
    uuid location_id FK
    text location_note
    double_precision latitude
    double_precision longitude
    text short_note
    incident_status status
    uuid assigned_to FK
    timestamptz reported_at
    timestamptz acknowledged_at
    timestamptz arrived_at
    timestamptz resolved_at
    integer escalation_level
    uuid submission_key
    text resolution_category
    text resolution_note
  }

  INCIDENT_EVENTS {
    uuid id PK
    uuid incident_id FK
    uuid actor_id FK
    text event_type
    incident_status from_status
    incident_status to_status
    jsonb meta
    timestamptz created_at
  }

  ESCALATION_RULES {
    uuid id PK
    incident_type incident_type
    integer level
    integer ack_timeout_seconds
    user_role escalate_to_role
  }

  NOTIFICATIONS {
    uuid id PK
    uuid user_id FK
    notification_type type
    text title
    text body
    text link
    timestamptz read_at
    timestamptz created_at
    text dedupe_key
  }

  AUDIT_LOGS {
    uuid id PK
    uuid actor_id FK
    text action
    text entity
    uuid entity_id
    jsonb meta
    timestamptz created_at
  }

  SENT_MESSAGES {
    uuid id PK
    uuid recipient_user_id FK
    text destination_phone
    text message
    text label
    timestamptz created_at
  }

  AUTH_USERS ||--|| PROFILES : "is represented by"
  DEPARTMENTS ||--o{ OFFICER_PROFILES : "contains"
  PROFILES ||--o| OFFICER_PROFILES : "has"
  OFFICER_PROFILES ||--o{ AVAILABILITY_SLOTS : "offers"
  PROFILES ||--o{ APPOINTMENTS : "patient books"
  OFFICER_PROFILES ||--o{ APPOINTMENTS : "officer receives"
  AVAILABILITY_SLOTS ||--o| APPOINTMENTS : "reserved by"
  PROFILES ||--o{ OPD_QUEUE_ENTRIES : "queues as"
  OFFICER_PROFILES ||--o{ OPD_QUEUE_ENTRIES : "serves"
  APPOINTMENTS ||--o| OPD_QUEUE_ENTRIES : "may create"
  OFFICER_PROFILES ||--o{ OPD_TOKEN_COUNTERS : "tracks tokens for"
  PROFILES ||--o{ RESPONDER_DUTY : "works shifts"
  PROFILES ||--o{ INCIDENTS : "reports"
  CAMPUS_LOCATIONS ||--o{ INCIDENTS : "locates"
  PROFILES o|--o{ INCIDENTS : "assigned to"
  INCIDENTS ||--o{ INCIDENT_EVENTS : "has history"
  PROFILES o|--o{ INCIDENT_EVENTS : "performed by"
  PROFILES ||--o{ NOTIFICATIONS : "receives"
  PROFILES o|--o{ AUDIT_LOGS : "actor for"
  PROFILES o|--o{ SENT_MESSAGES : "recipient of"
```

## Important constraints and coordination relationships

- `profiles.id` is the same UUID as `auth.users.id`. The profile is created
  through the auth-user trigger, and deleting an auth user cascades to the profile.
- `officer_profiles.profile_id` is unique, so a profile can have at most one
  officer profile. `officer_profiles.department_id` must reference a department.
- An availability slot belongs to one officer profile. An appointment may reserve
  exactly one slot (`appointments.slot_id` is unique), while an unused slot has no
  appointment. Slot and appointment deletions use restrict/cascade rules as defined
  by the migrations.
- OPD entries reference a patient and an officer directly, plus an optional
  appointment. Tokens are unique per officer, queue date, and token number; queue
  ordering is also unique per officer, date, and `queue_order`.
- `opd_token_counters` uses the composite primary key `(officer_id, queue_date)`;
  its officer foreign key cascades when the officer profile is deleted.
- Incident reporting is coordinated by direct foreign keys: a reporter, a campus
  location, and an optional current assignee. Incident events record status history
  and actor changes, with cascading deletion for events when their incident is deleted.
- Escalation rules do not have a foreign key to incidents. Their `incident_type`
  and `level` values are used by application coordination functions, while
  `escalate_to_role` is constrained to responder or admin.
- Notifications belong to a profile and may carry a dedupe key, but they do not
  have an incident or appointment foreign key. `sent_messages.recipient_user_id`
  is optional and becomes null when a recipient profile is deleted.
- Audit `entity_id` is a generic UUID and is not a foreign key, so it does not
  imply a relationship to one specific table.
- Every public base table is protected by RLS; the diagram records data
  relationships, not RLS visibility rules. The profile role and user identity
  must continue to be resolved server-side.
