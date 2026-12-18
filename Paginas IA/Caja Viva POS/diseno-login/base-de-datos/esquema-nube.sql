-- Caja Viva · DISEÑO para la fase en la nube (PostgreSQL). No está en uso.
-- Los ids son los mismos uid de la base local, así los datos de un equipo suben sin cambiar.
-- El dueño ya usa contraseña en la versión local; en la nube la misma persona entra con
-- correo y contraseña, y cada equipo queda vinculado a la tienda. Los cajeros siguen
-- usando PIN, pero solo en un equipo vinculado.

create table organizations (            -- el negocio (dueño de la cuenta)
  id            text primary key,
  name          text not null,
  nit           text,
  created_at    timestamptz not null default now()
);

create table stores (                   -- sedes; hoy siempre una
  id            text primary key,
  org_id        text not null references organizations(id),
  name          text not null,
  created_at    timestamptz not null default now()
);

create table accounts (                 -- acceso web del dueño
  id            text primary key,
  org_id        text not null references organizations(id),
  email         citext not null unique,
  password_hash text not null,          -- Argon2id, nunca PBKDF2 en el servidor
  mfa_secret    text,                   -- opcional: código de 6 dígitos
  created_at    timestamptz not null default now()
);

create table devices (                  -- cada computador o celular vinculado
  id            text primary key,       -- = meta.auth.deviceId local
  store_id      text not null references stores(id),
  name          text not null,          -- "Mostrador", "Celular de Ana"
  token_hash    text not null,          -- token del equipo, guardado con hash
  last_seen_at  timestamptz,
  revoked_at    timestamptz
);

create table users (                    -- personas que venden (mismo diseño que local)
  id            text primary key,
  org_id        text not null references organizations(id),
  account_id    text references accounts(id),  -- solo el dueño tiene cuenta web
  name          text not null,
  role          text not null check (role in ('owner','cashier')),
  color         text,
  secret_type   text not null check (secret_type in ('password','pin')),
  secret_hash   text not null,          -- Argon2id; el dueño usa password, los cajeros pin
  active        boolean not null default true,
  updated_at    timestamptz not null default now(),
  unique (org_id, name)
);

create table audit_log (
  id            text primary key,
  store_id      text not null references stores(id),
  device_id     text references devices(id),
  user_id       text references users(id),
  authorized_by text references users(id),
  action        text not null,
  ref           text,
  detail        text,
  at            timestamptz not null
);
create index on audit_log (store_id, at desc);

-- Las tablas de ventas, productos, turnos y movimientos suben tal cual existen hoy en
-- IndexedDB, con store_id, device_id y user_id agregados. La sincronización usa
-- updated_at + device_id (gana el cambio más reciente; las ventas nunca se editan, solo se anulan).
