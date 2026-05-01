# 🏛️ Alcaldía Report - Sistema de Monitoreo de Tareas

Sistema profesional de visualización y monitoreo de tareas integrado con **Plane API**, diseñado para el Centro Administrativo Distrital.

---

## 👨‍💻 Información del Proyecto
- **Desarrollador:** Joan Sebastian Cardenas
- **Aplicación:** Control de monitoreo de tareas
- **Institución:** Centro Administrativo Distrital

---

## 🛠️ Tecnologías Core
- **Backend:** [FastAPI](https://fastapi.tiangolo.com/) (Python 3.10+)
- **Frontend:** [React](https://reactjs.org/) + [Vite](https://vitejs.dev/) + [TailwindCSS](https://tailwindcss.com/)
- **Base de Datos:** [PostgreSQL](https://www.postgresql.org/)
- **Caché:** [Redis](https://redis.io/)
- **Infraestructura:** [Docker](https://www.docker.com/) & Docker Compose

---

## 📋 Arquitectura
1. El backend sincroniza con la API de Plane cada 60 segundos.
2. Los datos se normalizan en PostgreSQL.
3. El frontend consume datos optimizados mediante caché en Redis.

---

## ⚙️ Paso 1: Configuración de Variables de Entorno (`.env`)

El sistema utiliza un **único archivo `.env`** en la raíz. Este archivo es obligatorio tanto para Docker como para ejecución Local.

1. Crea el archivo desde la plantilla:
   ```bash
   cp .env.example .env
   ```
2. Edita el archivo `.env` e ingresa tus credenciales. Aquí tienes el desglose de lo que significa cada una:

### 🔑 Detalle de Variables

#### 🏢 Integración con Plane API
*   **PLANE_BASE_URL**: URL de tu instancia de Plane (Ej: `https://app.plane.so`).
*   **PLANE_API_KEY**: Tu token de acceso (User Settings -> API Keys).
*   **PLANE_WORKSPACE_SLUG**: Nombre corto de tu espacio de trabajo en la URL.
*   **PLANE_PROJECT_ID**: El UUID de tu proyecto en Plane.

#### 🗄️ Base de Datos (PostgreSQL)
*   **POSTGRES_SERVER**: `db` para Docker, `localhost` para ejecución local.
*   **POSTGRES_USER / POSTGRES_PASSWORD**: Credenciales de acceso a la DB.
*   **POSTGRES_DB**: Nombre de la base de datos (Ej: `plane_monitor`).

#### ⚡ Caché y Rendimiento (Redis)
*   **REDIS_URL**: Dirección del servidor Redis. 
    *   Docker: `redis://redis:6379/0`
    *   Local: `redis://localhost:6379/0`

#### 🛡️ Seguridad y Frontend
*   **SECRET_KEY**: Cadena aleatoria para firmar tokens de sesión.
*   **VITE_API_URL**: URL donde el Frontend buscará al Backend (Ej: `http://localhost:8000/api/v1`).
*   **ACCESS_TOKEN_EXPIRE_MINUTES**: Tiempo de vida de la sesión (Ej: `10080` para 7 días).

---

## 🚀 Paso 2: Opciones de Ejecución

Elige el método que prefieras para iniciar el sistema:

### Opción A: Despliegue con Docker (Recomendado)
Ideal para producción o si no quieres instalar dependencias en tu PC.

1. **Levantar el sistema:**
   ```bash
   docker compose up --build -d
   ```
2. **Ver estado de sincronización:**
   ```bash
   docker compose logs -f backend
   ```
3. **Limpieza total (Reset de Base de Datos):**
   ```bash
   docker compose down -v && docker compose up --build -d
   ```

### Opción B: Ejecución Local (Desarrollo)
Ideal para modificar el código y ver cambios instantáneos. Requiere Python 3.10+, Node.js 18+, Postgres y Redis instalados.

#### 1. Backend
```bash
cd backend
python -m venv venv
# Activar venv (Windows: .\venv\Scripts\activate | Linux: source venv/bin/activate)
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

#### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

---

## 🌐 Acceso al Sistema

| Modo | URL Frontend | URL Backend (API) | Documentación |
| :--- | :--- | :--- | :--- |
| **Docker** | [http://localhost](http://localhost) | [http://localhost:8000/api/v1](http://localhost:8000/api/v1) | [/docs](http://localhost:8000/docs) |
| **Local** | [http://localhost:5173](http://localhost:5173) | [http://localhost:8000/api/v1](http://localhost:8000/api/v1) | [/docs](http://localhost:8000/docs) |

---

## 🛡️ Características Principales
- **Sincronización Inteligente:** Actualización automática cada minuto.
- **Dashboard en Tiempo Real:** Métricas clave de rendimiento.
- **Unificación de Entorno:** Un solo `.env` para todo el proyecto.
- **Caché de Alto Rendimiento:** Consultas optimizadas con Redis.
- **Responsive Design:** Adaptado para monitores de oficina y dispositivos móviles.

---

## 👨‍💻 Créditos
Desarrollado con ❤️ para la gestión jurídica digital.
