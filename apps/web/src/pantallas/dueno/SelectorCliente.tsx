import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/api';
import type { Cliente } from '../../api/tipos';
import { useSesion } from '../../sesion/Sesion';
import { Campo, claseEntrada, PanelError } from '../../ui/base';

export function SelectorCliente({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { sesion } = useSesion();
  const clientes = useQuery({
    queryKey: ['clientes-selector', sesion?.tienda?.id],
    queryFn: async () => {
      const todos: Cliente[] = [];
      for (let pagina = 1; ; pagina++) {
        const respuesta = await api.clientes({ pagina, tamano: 200 });
        todos.push(...respuesta.items);
        if (todos.length >= respuesta.total || !respuesta.items.length) break;
      }
      return todos.sort((a, b) => `${a.apellidos} ${a.nombres}`.localeCompare(`${b.apellidos} ${b.nombres}`));
    },
  });
  return <div>
    <Campo etiqueta="Cliente" ayuda="Selecciona un cliente registrado por su nombre y DNI.">{id =>
      <select id={id} className={claseEntrada} value={value} onChange={e => onChange(e.target.value)} disabled={clientes.isLoading}>
        <option value="">{clientes.isLoading ? 'Cargando clientes…' : 'Todos los clientes'}</option>
        {clientes.data?.map(c => <option key={c.id} value={c.id}>{c.nombres} {c.apellidos} · DNI {c.dni}</option>)}
      </select>
    }</Campo>
    {clientes.error && <PanelError error={clientes.error} reintentar={clientes.refetch} />}
  </div>;
}
