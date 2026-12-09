import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Check,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCog,
  X,
} from "lucide-react";
import "./team.css";

type Role = "owner" | "staff";
type Member = {
  id: number;
  name: string;
  email: string;
  role: Role;
  is_active: number;
  last_login_at: string | null;
  created_at: string;
};

async function request<T = any>(
  api: string,
  path: string,
  init: RequestInit = {},
  csrf?: string,
): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.message || "No se pudo completar la operación");
  return data as T;
}

function lastAccess(value: string | null) {
  if (!value) return "Sin accesos todavía";
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "Sin accesos todavía";
  return `Último acceso: ${date.toLocaleDateString("es-DO", {
    day: "numeric",
    month: "short",
  })} · ${date.toLocaleTimeString("es-DO", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

export default function TeamManager({
  api,
  csrf,
}: {
  api: string;
  csrf?: string;
}) {
  const [items, setItems] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<Role>("staff");
  const [editPassword, setEditPassword] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    request<{ items: Member[] }>(api, "/api/admin/team")
      .then((data) => setItems(data.items || []))
      .catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "No se pudo cargar el equipo",
        ),
      )
      .finally(() => setLoading(false));
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ item: Member }>(
        api,
        "/api/admin/team",
        {
          method: "POST",
          body: JSON.stringify({
            name: String(data.get("name") || ""),
            email: String(data.get("email") || ""),
            password: String(data.get("password") || ""),
            role: String(data.get("role") || "staff"),
          }),
        },
        csrf,
      );
      setItems((current) => [...current, result.item]);
      form.reset();
      setCreating(false);
      setNotice(`Acceso creado para ${result.item.name}.`);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "No se pudo crear el acceso",
      );
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (member: Member) => {
    setEditing(member);
    setEditName(member.name);
    setEditRole(member.role);
    setEditPassword("");
    setEditActive(member.is_active === 1);
    setError("");
    setNotice("");
  };

  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ item: Member }>(
        api,
        `/api/admin/team/${editing.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            name: editName.trim(),
            role: editRole,
            is_active: editActive ? 1 : 0,
            ...(editPassword.trim() ? { password: editPassword } : {}),
          }),
        },
        csrf,
      );
      setItems((current) =>
        current.map((member) =>
          member.id === result.item.id ? result.item : member,
        ),
      );
      setEditing(null);
      setEditPassword("");
      setNotice(`Acceso de ${result.item.name} actualizado.`);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo actualizar el acceso",
      );
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (member: Member) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await request<{ item: Member }>(
        api,
        `/api/admin/team/${member.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ is_active: member.is_active === 1 ? 0 : 1 }),
        },
        csrf,
      );
      setItems((current) =>
        current.map((row) => (row.id === result.item.id ? result.item : row)),
      );
      setNotice(
        result.item.is_active === 1
          ? `Acceso de ${result.item.name} activado.`
          : `Acceso de ${result.item.name} desactivado.`,
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "No se pudo cambiar el estado del acceso",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="team-admin">
      <div className="team-head">
        <div>
          <p className="eyebrow">ACCESOS</p>
          <h1>Equipo</h1>
          <p className="muted">
            Crea accesos para el personal. El equipo entra en /staff y solo ve
            los pedidos de mesa.
          </p>
        </div>
        <div className="team-actions">
          <button
            type="button"
            className="icon-button"
            onClick={load}
            disabled={loading}
            aria-label="Actualizar equipo"
            title="Actualizar equipo"
          >
            <RefreshCw size={16} />
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              setCreating(true);
              setError("");
              setNotice("");
            }}
          >
            <Plus size={15} /> Añadir acceso
          </button>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="digital-pages-notice" role="status">
          <Check size={15} /> {notice}
        </div>
      )}

      {creating && (
        <form className="team-form" onSubmit={create}>
          <div className="team-form-head">
            <strong>
              <UserCog size={16} /> Nuevo acceso
            </strong>
            <button
              type="button"
              onClick={() => setCreating(false)}
              aria-label="Cerrar formulario"
            >
              <X size={16} />
            </button>
          </div>
          <div className="team-form-grid">
            <label>
              Nombre
              <input name="name" required maxLength={120} placeholder="Ej. Ana Pérez" />
            </label>
            <label>
              Correo electrónico
              <input
                name="email"
                type="email"
                required
                placeholder="ana@minegocio.com"
              />
            </label>
            <label>
              Contraseña inicial
              <input
                name="password"
                type="password"
                required
                minLength={8}
                placeholder="Mínimo 8 caracteres"
              />
            </label>
            <label>
              Rol
              <select name="role" defaultValue="staff">
                <option value="staff">Equipo · solo pedidos</option>
                <option value="owner">Propietario · panel completo</option>
              </select>
            </label>
          </div>
          <div className="team-form-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setCreating(false)}
            >
              Cancelar
            </button>
            <button className="button" disabled={busy}>
              {busy ? "Creando…" : "Crear acceso"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="team-state">Cargando accesos…</p>
      ) : (
        <div className="team-list">
          {items.map((member) => (
            <article className="team-card" key={member.id}>
              <div className="team-card-main">
                <div className="team-card-id">
                  <strong>{member.name}</strong>
                  <span className={`team-role ${member.role}`}>
                    {member.role === "owner" ? "Propietario" : "Equipo"}
                  </span>
                  {member.is_active !== 1 && (
                    <span className="team-off">Inactivo</span>
                  )}
                </div>
                <p>{member.email}</p>
                <small>{lastAccess(member.last_login_at)}</small>
              </div>
              <div className="team-card-actions">
                <button type="button" onClick={() => startEdit(member)}>
                  <Pencil size={14} /> Editar
                </button>
                <button
                  type="button"
                  onClick={() => void toggle(member)}
                  disabled={busy}
                >
                  {member.is_active === 1 ? "Desactivar" : "Activar"}
                </button>
              </div>
              {editing?.id === member.id && (
                <form className="team-edit" onSubmit={saveEdit}>
                  <div className="team-form-grid">
                    <label>
                      Nombre
                      <input
                        required
                        maxLength={120}
                        value={editName}
                        onChange={(event) => setEditName(event.target.value)}
                      />
                    </label>
                    <label>
                      Rol
                      <select
                        value={editRole}
                        onChange={(event) =>
                          setEditRole(event.target.value as Role)
                        }
                      >
                        <option value="staff">Equipo · solo pedidos</option>
                        <option value="owner">Propietario · panel completo</option>
                      </select>
                    </label>
                    <label>
                      Nueva contraseña (opcional)
                      <input
                        type="password"
                        minLength={8}
                        value={editPassword}
                        onChange={(event) => setEditPassword(event.target.value)}
                        placeholder="Dejar vacío para no cambiar"
                      />
                    </label>
                    <label className="team-check">
                      <input
                        type="checkbox"
                        checked={editActive}
                        onChange={(event) => setEditActive(event.target.checked)}
                      />
                      Acceso activo
                    </label>
                  </div>
                  <div className="team-form-actions">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => setEditing(null)}
                    >
                      Cancelar
                    </button>
                    <button className="button" disabled={busy}>
                      {busy ? "Guardando…" : "Guardar cambios"}
                    </button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </div>
      )}

      <div className="team-note">
        <ShieldCheck size={16} />
        <p>
          El propietario ve todo el panel. El equipo solo entra en{" "}
          <code>/staff</code> para atender pedidos. Nunca compartas la
          contraseña del propietario con el personal.
        </p>
      </div>
    </section>
  );
}
