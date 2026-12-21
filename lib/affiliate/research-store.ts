import { affiliateFirestore } from "./firebase";
import { researchBrands, researchFace, researchNoteTextAllowed, researchPersonName, creatorProfileLink, darkugcLink } from "./research-record";

export type ResearchNote = {
  id: string;
  length: string;
  face: "face" | "faceless";
  shape: string;
  url: string;
  createdAt: string;
};

export type ResearchCreator = {
  id: string;
  name: string;
  profileUrl: string;
  brands: string[];
  noteId: string;
  createdAt: string;
};

function notes() {
  return affiliateFirestore().collection("researchNotes");
}

function creators() {
  return affiliateFirestore().collection("researchCreators");
}

export async function listResearchNotes(): Promise<ResearchNote[]> {
  const snap = await notes().get();
  return snap.docs
    .map((doc) => {
      const data = doc.data();
      const face = researchFace(typeof data.face === "string" ? data.face : "");
      const url = darkugcLink(typeof data.url === "string" ? data.url : "");
      const length = researchNoteTextAllowed(typeof data.length === "string" ? data.length : "");
      const shape = researchNoteTextAllowed(typeof data.shape === "string" ? data.shape : "");
      if (!face || !url || !length || !shape) return null;
      return { id: doc.id, length, face, shape, url, createdAt: typeof data.createdAt === "string" ? data.createdAt : "" };
    })
    .filter((note): note is ResearchNote => Boolean(note))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export async function researchNote(id: string) {
  if (!/^[A-Za-z0-9]{8,40}$/.test(id)) return null;
  const notes = await listResearchNotes();
  return notes.find((note) => note.id === id) ?? null;
}

export async function saveResearchNote(input: { length: string; face: "face" | "faceless"; shape: string; url: string; createdBy: string }) {
  const length = researchNoteTextAllowed(input.length);
  const shape = researchNoteTextAllowed(input.shape);
  const url = darkugcLink(input.url);
  if (!length || !shape || !url) return "";
  const ref = notes().doc();
  await ref.set({
    length,
    face: input.face,
    shape,
    url,
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy.slice(0, 80),
  });
  return ref.id;
}

export async function listResearchCreators(): Promise<ResearchCreator[]> {
  const snap = await creators().get();
  return snap.docs
    .map((doc) => {
      const data = doc.data();
      const name = researchPersonName(typeof data.name === "string" ? data.name : "");
      const profileUrl = creatorProfileLink(typeof data.profileUrl === "string" ? data.profileUrl : "");
      const brands = researchBrands(Array.isArray(data.brands) ? data.brands.join(", ") : "");
      if (!name || !profileUrl) return null;
      return {
        id: doc.id,
        name,
        profileUrl,
        brands,
        noteId: typeof data.noteId === "string" ? data.noteId : "",
        createdAt: typeof data.createdAt === "string" ? data.createdAt : "",
      };
    })
    .filter((creator): creator is ResearchCreator => Boolean(creator))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export async function saveResearchCreator(input: { name: string; profileUrl: string; brands: string[]; noteId: string; createdBy: string }) {
  const name = researchPersonName(input.name);
  const profileUrl = creatorProfileLink(input.profileUrl);
  if (!name || !profileUrl) return "";
  const noteId = /^[A-Za-z0-9]{8,40}$/.test(input.noteId) ? input.noteId : "";
  const ref = creators().doc();
  await ref.set({
    name,
    profileUrl,
    brands: researchBrands(input.brands.join(", ")),
    noteId,
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy.slice(0, 80),
  });
  return ref.id;
}
