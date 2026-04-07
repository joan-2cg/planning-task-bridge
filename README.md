
---

## 👨‍💻 Información del Proyecto
- **Desarrollador:** Joan Sebastian Cardenas
- **Aplicación:** Control de monitoreo de tareas
- **Institución:** Centro Administrativo Distrital

---



#  Control de Monitoreo de Tareas (CMT)
### Centro Administrativo Distrital

CMT es una plataforma de visualización en tiempo real de alto rendimiento, diseñada para centralizar y monitorear el progreso de proyectos legales y operativos gestionados en **Plane**. Proporciona una interfaz premium con capacidades de sincronización bidireccional y analíticas avanzadas.

---

## 🛠️ Tecnologías Core

- **Backend:** [FastAPI](https://fastapi.tiangolo.com/) (Python 3.10+) - Arquitectura asíncrona de alto desempeño.
- **Frontend:** [React](https://reactjs.org/) + [Vite](https://vitejs.dev/) + [TailwindCSS](https://tailwindcss.com/) - Interfaz reactiva con **Framer Motion**.
- **Base de Datos:** [PostgreSQL](https://www.postgresql.org/) - Almacenamiento persistente y estructurado.
- **Caché & Workers:** [Redis](https://redis.io/) - Optimización de respuestas y colas de procesos.
- **Infraestructura:** [Docker](https://www.docker.com/) & Docker Compose - Despliegue orquestado y escalable.

---

## 📋 Arquitectura del Sistema

El sistema utiliza un patrón de **Sincronización Periódica Inteligente**:
1. El backend consulta la API de Plane cada 60 segundos (ajustable).
2. Los datos se normalizan y se guardan en PostgreSQL.
3. El frontend consume una API optimizada (Caché en Redis) para renderizar tableros Kanban y analíticas.

```mermaid
graph LR
    P[Plane API] --> BS[Sync Service]
    BS --> DB[(PostgreSQL)]
    DB --> API[FastAPI Backend]
    API --> RD[Redis Cache]
    API --> FE[React Frontend]
```

---

## 🚀 Despliegue con Docker (Recomendado)

La forma más rápida de iniciar el sistema es usando Docker Compose.

### 1. Requisitos Previos
- Docker y Docker Compose instalados.
- Token de API de Plane.

### 2. Configuración de Entorno
Crea un archivo `.env` en la raíz con el siguiente formato:

```env
# --- INTEGRACIÓN CON PLANE API ---
PLANE_BASE_URL=https://app.plane.so
PLANE_API_KEY=tu_api_key_aqui
PLANE_WORKSPACE_SLUG=tu_workspace_slug
PLANE_PROJECT_ID=tu_project_id_uuid

# --- BASE DE DATOS (POSTGRES) ---
POSTGRES_USER=postgres
POSTGRES_PASSWORD=secure_password
POSTGRES_DB=monitor_db
POSTGRES_HOST=db

# --- CACHÉ (REDIS) ---
REDIS_URL=redis://redis:6379/0

# --- FRONTEND (OPCIONAL) ---
VITE_API_URL=http://localhost:8000/api/v1
```

### 3. Iniciar el Sistema
```bash
docker compose up --build -d
```
---

## 🌐 Acceso al Sistema

Una vez que los contenedores estén corriendo, puedes acceder a los diferentes componentes del sistema:

| Componente | URL Local (Docker) | Puerto | Descripción |
| :--- | :--- | :--- | :--- |
| **Frontend (App)** | [http://localhost](http://localhost) | 80 | Interfaz principal de monitoreo |
| **Backend API** | [http://localhost:8000/api/v1](http://localhost:8000/api/v1) | 8000 | Gateway de datos y sincronización |
| **Documentación (Swagger)** | [http://localhost:8000/docs](http://localhost:8000/docs) | 8000 | Documentación interactiva técnica |

> [!TIP]
> **Despliegue Externo:** Gracias a la lógica de autodetección integrada, si instalas este proyecto en un servidor remoto, solo necesitas ingresar a la **IP del servidor** y el sistema reconocerá automáticamente la ubicación del Backend.

---

## 🛡️ Características Principales
- **Dashboard en Tiempo Real:** Actualización automática cada 60 segundos.
- **Módulos Legales:** Desglose detallado por áreas de gestión.
- **Tablero Kanban:** Visualización clara de cuellos de botella y bloqueos.
- **Precisión Horaria:** Sincronización exacta con la zona horaria de Colombia (America/Bogota).
- **Acceso Seguro:** Sistema de autenticación integrado.

---

