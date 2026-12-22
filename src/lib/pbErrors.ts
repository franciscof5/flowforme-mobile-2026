export function pbErrorMessage(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  if (status === 400) return 'Dados inválidos. Verifique os campos enviados.';
  if (status === 401) return 'Sessão expirada. Entre novamente.';
  if (status === 403) return 'Você não tem permissão para essa ação.';
  if (status === 404) return 'Registro não encontrado.';
  if (error instanceof Error && error.message) return error.message;
  return 'Não foi possível concluir a operação.';
}
