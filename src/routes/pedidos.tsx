import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { fetchOrdersByUser, formatDateTime } from "@/lib/orders";
import {
  DELIVERY_PAYMENT_LABELS,
  PAYMENT_LABELS,
  STATUS_LABELS,
  formatPrice,
  type Order,
} from "@/lib/types";

export const Route = createFileRoute("/pedidos")({
  head: () => ({
    meta: [
      { title: "Meus pedidos — Use D'lua" },
      { name: "description", content: "Veja os pedidos que você já fez na Use D'lua." },
    ],
  }),
  component: OrdersPage,
});

function paymentText(order: Order) {
  const base = PAYMENT_LABELS[order.formaPagamento];
  if (order.formaPagamento === "entrega" && order.pagamentoEntrega) {
    return `${base} (${DELIVERY_PAYMENT_LABELS[order.pagamentoEntrega]})`;
  }
  return base;
}

function OrderCard({ order }: { order: Order }) {
  const a = order.enderecoEntrega;
  return (
    <article className="border border-border bg-card p-6 sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm">Pedido feito em {formatDateTime(order.criadoEm)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Nº {order.id}</p>
        </div>
        <span className="bg-secondary px-3 py-1 text-xs uppercase tracking-[0.16em]">
          {STATUS_LABELS[order.status]}
        </span>
      </header>

      <ul className="mt-6 divide-y divide-border border-y border-border">
        {order.itens.map((item, i) => (
          <li key={`${item.productId}-${i}`} className="flex items-center gap-4 py-4">
            {item.image && (
              <img
                src={item.image}
                alt={item.name}
                className="h-16 w-14 object-cover"
                loading="lazy"
              />
            )}
            <div className="flex-1 text-sm">
              <p>{item.name}</p>
              <p className="text-muted-foreground">
                {item.size} · {item.color} · {item.quantity}x
              </p>
            </div>
            <span className="text-sm">{formatPrice(item.price * item.quantity)}</span>
          </li>
        ))}
      </ul>

      <dl className="mt-6 grid gap-1 text-sm sm:ml-auto sm:max-w-xs">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd>{formatPrice(order.subtotal)}</dd>
        </div>
        {order.desconto > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Desconto</dt>
            <dd>-{formatPrice(order.desconto)}</dd>
          </div>
        )}
        {(order.taxaEntrega ?? 0) > 0 && (
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Taxa de entrega</dt>
            <dd>{formatPrice(order.taxaEntrega ?? 0)}</dd>
          </div>
        )}
        <div className="flex justify-between border-t border-border pt-2">
          <dt>Total</dt>
          <dd>{formatPrice(order.total)}</dd>
        </div>
      </dl>

      <div className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
        <div className="bg-secondary p-4">
          <p className="eyebrow">Entrega</p>
          <p className="mt-2">{a.nome}</p>
          <p className="text-muted-foreground">
            {a.rua}, {a.numero} {a.complemento} — {a.bairro}
          </p>
        </div>
        <div className="bg-secondary p-4">
          <p className="eyebrow">Pagamento</p>
          <p className="mt-2">{paymentText(order)}</p>
        </div>
      </div>
    </article>
  );
}

function OrdersPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState(false);
  const uid = user?.uid;

  // Quem não está logado vai para a página de login
  useEffect(() => {
    if (!loading && !user) navigate({ to: "/conta" });
  }, [user, loading, navigate]);

  // Busca os pedidos do cliente logado
  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    fetchOrdersByUser(uid)
      .then((list) => {
        if (!cancelled) setOrders(list);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  if (loading || !user) return null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <p className="eyebrow">Minha conta</p>
      <h1 className="mt-2 text-4xl">Meus pedidos</h1>

      {error && (
        <p className="mt-10 text-sm text-muted-foreground">
          Não foi possível carregar seus pedidos agora. Tente novamente em instantes.
        </p>
      )}

      {!error && orders === null && (
        <p className="mt-10 text-sm text-muted-foreground">Carregando…</p>
      )}

      {orders && orders.length === 0 && (
        <div className="mt-10 border border-border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">Você ainda não fez nenhum pedido.</p>
          <Link to="/busca" search={{ q: "" }} className="btn-gold mt-6">
            Ver produtos
          </Link>
        </div>
      )}

      <div className="mt-10 grid gap-6">
        {orders?.map((o) => (
          <OrderCard key={o.id} order={o} />
        ))}
      </div>
    </div>
  );
}
