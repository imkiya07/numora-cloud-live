"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { PageHeader, Field, inputCls, btnPrimary, btnGhost, Spinner, ErrorBox, cardCls, Badge, fmtDate } from "@/components/ui";

export default function ProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const [name, setName] = useState("");
  const [vCountry, setVCountry] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [sessions, setSessions] = useState<any[]>([]);
  const [verification, setVerification] = useState<any>(null);
  const [vName, setVName] = useState("");
  const [vType, setVType] = useState("passport");
  const [vRef, setVRef] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.me().then((me) => { setName(me.name || ""); }).catch(() => undefined);
    api.sessions().then(setSessions).catch(() => undefined);
    api.verification().then((v) => setVerification(v.identity)).catch(() => undefined);
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.updateProfile({ name });
      await refreshUser();
      setNotice("Profile saved.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setNotice("Password changed. Other sessions were signed out.");
      api.sessions().then(setSessions).catch(() => undefined);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const v = await api.submitVerification({ fullName: vName, documentType: vType, documentRef: vRef, country: vCountry || undefined });
      setVerification(v);
      setNotice("Verification submitted for review.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Profile & security" sub="Your details, password, sessions and identity verification." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {notice && <div className="mb-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">{notice}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={saveProfile} className={`${cardCls} space-y-4`}>
          <h3 className="font-semibold text-white">Profile</h3>
          <Field label="Full name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label="Email">
            <input className={inputCls} value={user?.email || ""} disabled />
          </Field>
          <div className="flex items-center gap-2 text-sm">
            {user?.emailVerified ? <Badge tone="teal">Email verified</Badge> : <Badge tone="amber">Email not verified</Badge>}
          </div>
          <button className={btnPrimary} disabled={busy}>Save profile</button>
        </form>

        <form onSubmit={changePw} className={`${cardCls} space-y-4`}>
          <h3 className="font-semibold text-white">Change password</h3>
          <Field label="Current password"><input className={inputCls} type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></Field>
          <Field label="New password"><input className={inputCls} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={8} /></Field>
          <button className={btnPrimary} disabled={busy}>Change password</button>
          <div>
            <h4 className="mt-2 text-sm font-semibold text-white">Active sessions</h4>
            {sessions.length === 0 ? (
              <p className="mt-1 text-sm text-mist">No sessions found.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {sessions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between rounded-xl border border-line/70 px-3 py-2 text-sm">
                    <span className="text-mist">Signed in {fmtDate(s.createdAt)} · expires {fmtDate(s.expiresAt)}</span>
                    <button type="button" className="text-xs font-medium text-red-300" onClick={async () => { await api.revokeSession(s.id); api.sessions().then(setSessions).catch(() => undefined); }}>
                      Revoke
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className={`${btnGhost} mt-4`} onClick={logout}>Log out everywhere (this device)</button>
          </div>
        </form>
      </div>

      <div className={`${cardCls} mt-6`}>
        <h3 className="font-semibold text-white">Identity verification (KYC)</h3>
        <p className="mt-1 text-sm text-mist">
          Some countries and use cases require identity verification before numbers can be activated. Submit your document reference and our team will review it.
        </p>
        {verification ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <Badge tone={verification.status === "APPROVED" ? "teal" : verification.status === "REJECTED" ? "red" : "amber"}>{verification.status}</Badge>
            <span className="text-mist">
              {verification.notes ? `${verification.notes} · ` : ""}Ref {verification.documentRef || "—"} · submitted {fmtDate(verification.createdAt)}
            </span>
          </div>
        ) : (
          <form onSubmit={submitVerification} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Full legal name"><input className={inputCls} value={vName} onChange={(e) => setVName(e.target.value)} required /></Field>
            <Field label="Document type">
              <select className={inputCls} value={vType} onChange={(e) => setVType(e.target.value)}>
                <option value="passport">Passport</option>
                <option value="national_id">National ID</option>
                <option value="driving_license">Driving licence</option>
                <option value="business_registration">Business registration</option>
              </select>
            </Field>
            <Field label="Document number / reference"><input className={inputCls} value={vRef} onChange={(e) => setVRef(e.target.value)} required /></Field>
            <Field label="Country (optional)"><input className={inputCls} value={vCountry} onChange={(e) => setVCountry(e.target.value)} placeholder="e.g. US" /></Field>
            <div><button className={btnPrimary} disabled={busy}>Submit for review</button></div>
          </form>
        )}
      </div>
    </div>
  );
}
