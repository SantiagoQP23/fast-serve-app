import { create } from "zustand";
import type { ComboDraftItem } from "@/presentation/menu-management/components/combo-contents-editor";

/**
 * Hands the combo editor's product picker its request and the products
 * picked back to the editor. `take` reads them once and clears them.
 */
interface ComboPickerState {
  /** A choice picks several products for one part; fixed ones, one each. */
  choice: boolean;
  /** Products already in the choice being edited. */
  initial: ComboDraftItem[];
  picked: ComboDraftItem[] | null;
  open: (choice: boolean, initial: ComboDraftItem[]) => void;
  finish: (picked: ComboDraftItem[]) => void;
  take: () => ComboDraftItem[] | null;
}

export const useComboPickerStore = create<ComboPickerState>()((set, get) => ({
  choice: false,
  initial: [],
  picked: null,
  open: (choice, initial) => set({ choice, initial, picked: null }),
  finish: (picked) => set({ picked }),
  take: () => {
    const picked = get().picked;
    if (picked) set({ picked: null });
    return picked;
  },
}));
