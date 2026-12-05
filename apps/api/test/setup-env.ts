// Tests run against the real test database (numora_test) with NO provider or
// payment credentials: the honest not-configured states are part of the spec.
process.env.DATABASE_URL = 'postgresql://numora@127.0.0.1:5546/numora_test';
process.env.JWT_SECRET = '<redacted>';
delete process.env.TELNYX_API_KEY;
delete process.env.TELNYX_PUBLIC_KEY;
delete process.env.TWILIO_ACCOUNT_SID;
delete process.env.TWILIO_AUTH_TOKEN;
delete process.env.STRIPE_SECRET_KEY;
delete process.env.STRIPE_WEBHOOK_SECRET;
delete process.env.MAILGUN_API_KEY;
delete process.env.MAILGUN_DOMAIN;
delete process.env.PUBLIC_API_URL;
