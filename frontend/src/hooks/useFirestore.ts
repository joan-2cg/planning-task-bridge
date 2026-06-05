import { useEffect, useState, useRef } from "react";
import {
  collection,
  query,
  where,
  onSnapshot,
  orderBy,
  limit,
  QueryConstraint,
  DocumentData,
} from "firebase/firestore";
import { db } from "../lib/firebase";

// ─────────────────────────────────────────────
// Hook genérico: escucha una colección en tiempo real
// ─────────────────────────────────────────────
export function useCollection<T = DocumentData>(
  collectionName: string,
  constraints: QueryConstraint[] = []
) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const col = collection(db, collectionName);
    const q = constraints.length > 0 ? query(col, ...constraints) : query(col);

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as T[];
        setData(docs);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionName]);

  return { data, loading, error };
}

// ─────────────────────────────────────────────
// Hook: módulos en tiempo real
// ─────────────────────────────────────────────
export function useModules() {
  return useCollection("modules");
}

// ─────────────────────────────────────────────
// Hook: issues en tiempo real (todas)
// ─────────────────────────────────────────────
export function useIssues() {
  return useCollection("issues");
}

// ─────────────────────────────────────────────
// Hook: issues de un módulo específico
// ─────────────────────────────────────────────
export function useIssuesByModule(moduleId: string | null) {
  const [data, setData] = useState<DocumentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!moduleId) {
      setData([]);
      setLoading(false);
      return;
    }

    const col = collection(db, "issues");
    const q = query(col, where("module_ids", "array-contains", moduleId));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setData(
          snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }))
        );
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [moduleId]);

  return { data, loading, error };
}

// ─────────────────────────────────────────────
// Hook: issues recientes (últimas N por updated_at)
// ─────────────────────────────────────────────
export function useRecentIssues(count: number = 15) {
  return useCollection("issues", [
    orderBy("updated_at_plane", "desc"),
    limit(count),
  ]);
}

// ─────────────────────────────────────────────
// Hook: estados en tiempo real
// ─────────────────────────────────────────────
export function useStates() {
  return useCollection("states");
}

// ─────────────────────────────────────────────
// Hook: config del sistema en tiempo real
// ─────────────────────────────────────────────
export function useSystemConfig() {
  return useCollection("config");
}
