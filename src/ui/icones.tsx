const D: Record<string, string> = {
  voltar: "M15 5l-7 7 7 7", avancar: "M9 5l7 7-7 7", girar: "M4 9a8 8 0 0 1 14-3l2 2M20 3v5h-5M20 15a8 8 0 0 1-14 3l-2-2M4 21v-5h5",
  bandeira: "M6 21V4M6 5c4-3 8 3 13 0v9c-5 3-9-3-13 0", empate: "M5 9h14M5 15h14", som: "M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11",
  mudo: "M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4", lupa: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5", mais: "M5 12h.01M12 12h.01M19 12h.01",
  tabuleiro: "M4 4h16v16H4zM4 12h16M12 4v16", puzzle: "M4 7h5a2.5 2.5 0 1 1 5 0h5v5a2.5 2.5 0 1 0 0 5v3H4z", lista: "M4 6h16M4 12h16M4 18h10",
  ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5", enviar: "M12 15V4M8 7.5L12 4l4 3.5M6 11H5v9h14v-9h-1", copiar: "M9 9h11v11H9zM5 15H4V4h11v1",
  fechar: "M6 6l12 12M18 6L6 18", repetir: "M4 12a8 8 0 1 1 3 6.2M4 19v-5h5", lampada: "M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 2H9s0-1-1-2z", lixo: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  pessoa: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-5 4-7 8-7s7 2 8 7", baixar: "M12 4v11M8 11.5l4 3.5 4-3.5M5 20h14", mesa: "M8 3h8v5H8zM8 16h8v5H8zM3 12h18", certo: "M5 13l5 5L20 6",
  livro: "M12 6.5C10 5 7 4.5 4 5v13.5c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5V20", cadeado: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3", cabeca: "M9 21v-3H7a2 2 0 0 1-2-2v-2l-1.5-1L5 10a7 7 0 1 1 11 5.7V21",
};
export const Icone = ({ n, t = 24 }: { n: string; t?: number }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={n === "mais" ? 3.4 : 2} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={D[n]} /></svg>
);
