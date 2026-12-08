export function obtenerUsuarioLocal() {

  const key =
    "sb-qexgbswdbwlpydolpcll-auth-token";


  try {

    const storedSession = localStorage.getItem(key);
    const session =
      JSON.parse(storedSession);


    return (
      session?.user?.id ??
      null
    );

  } catch (error) {

    console.error(
      "Sesión local inválida:",
      error
    );

    return null;

  }

}
