-- +goose Up
ALTER TABLE care_home_invitations
    ADD COLUMN access_mode care_home_member_access_mode NOT NULL DEFAULT 'home_wide',
    ADD COLUMN granted_patient_ids uuid[] NOT NULL DEFAULT '{}';

-- +goose Down
ALTER TABLE care_home_invitations
    DROP COLUMN granted_patient_ids,
    DROP COLUMN access_mode;
