-- +goose Up
CREATE TYPE share_request_status AS ENUM ('pending', 'approved', 'declined', 'expired');

CREATE TABLE seizure_record_share_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    seizure_record_id uuid REFERENCES seizure_records (id) ON DELETE CASCADE,
    requested_by uuid REFERENCES user_profiles (id) ON DELETE SET NULL,
    recipient_email varchar NOT NULL,
    expires_in_days integer NOT NULL,
    status share_request_status NOT NULL DEFAULT 'pending',
    reviewed_by uuid REFERENCES user_profiles (id) ON DELETE SET NULL,
    reviewed_at timestamp,
    decline_reason text,
    resulting_share_id uuid REFERENCES seizure_record_shares (id) ON DELETE SET NULL,
    review_deadline timestamp NOT NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    updated_at timestamp DEFAULT now() NOT NULL
);
ALTER TABLE seizure_record_share_requests ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_share_requests_pending_deadline
    ON seizure_record_share_requests (review_deadline)
    WHERE (status = 'pending'::share_request_status);

CREATE TABLE notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES user_profiles (id) ON DELETE CASCADE,
    type varchar NOT NULL,
    title varchar NOT NULL,
    body text,
    link varchar,
    read_at timestamp,
    created_at timestamp DEFAULT now() NOT NULL
);
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_notifications_user_created
    ON notifications (user_id, created_at DESC);

CREATE TABLE patient_approved_recipients (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id uuid NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
    email varchar NOT NULL,
    added_by uuid REFERENCES user_profiles (id) ON DELETE SET NULL,
    created_at timestamp DEFAULT now() NOT NULL,
    UNIQUE (patient_id, email)
);
ALTER TABLE patient_approved_recipients ENABLE ROW LEVEL SECURITY;

-- +goose Down
DROP TABLE patient_approved_recipients;
DROP TABLE notifications;
DROP TABLE seizure_record_share_requests;
DROP TYPE share_request_status;
