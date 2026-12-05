let zadnjaRevizija = 0;

export function sljedecaRevizijaDohvata(): number {
  zadnjaRevizija += 1;
  return zadnjaRevizija;
}
