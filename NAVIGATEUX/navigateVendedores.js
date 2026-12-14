export function NavigateVendedores(navigate) {
  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "navigate-ux-item";
  boton.innerHTML = `
    <svg class="navigate-ux-icon" viewBox="0 0 24 24" aria-hidden="true"
      fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4.5a4 4 0 0 1 0 7M18 14.5a5 5 0 0 1 4 5V21" />
    </svg>
    <span>Vendedores</span>
  `;
  boton.addEventListener("click", () => navigate("vendedores"));
  return boton;
}
