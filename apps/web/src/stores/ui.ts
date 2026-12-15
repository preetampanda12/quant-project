import { create } from 'zustand';

interface UiState { sidebarOpen: boolean; selectedDate: string | null; setSidebarOpen(open: boolean): void; setSelectedDate(date: string | null): void; }
export const useUiStore = create<UiState>((set) => ({
  sidebarOpen: false,
  selectedDate: null,
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setSelectedDate: (selectedDate) => set({ selectedDate }),
}));
