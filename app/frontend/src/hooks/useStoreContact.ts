import { useEffect, useState } from "react";
import { getStoreContact, type StoreContact } from "../api/store";

const EMPTY: StoreContact = { whatsapp: null };
let cached: Promise<StoreContact> | null = null;

/** The store's public contact. Fetched once per page load; a failure reads as "no contact set". */
export function useStoreContact(): StoreContact {
  const [contact, setContact] = useState<StoreContact>(EMPTY);
  useEffect(() => {
    let active = true;
    cached ??= getStoreContact().catch(() => EMPTY);
    cached.then((value) => active && setContact(value));
    return () => {
      active = false;
    };
  }, []);
  return contact;
}
