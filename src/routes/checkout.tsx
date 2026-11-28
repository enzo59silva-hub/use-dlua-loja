import { useState, useEffect, useRef } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/lib/cart";
import { useAuth } from "@/lib/auth";
import { createOrder, decrementStock, fetchOrdersByUser, setDeliveryPayment } from "@/lib/orders";
import { OrderSummary } from "@/components/OrderSummary";
import {
  DELIVERY_PAYMENT_LABELS,
  PAYMENT_LABELS,
  SHIPPING_FEE,
  formatPrice,
  type DeliveryPaymentMethod,
  type Order,
  type PaymentMethod,
  type ShippingAddress,
} from "@/lib/types";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "Checkout — Use D'lua" },
      {
        name: "description",
        content: "Finalize sua compra na Use D'lua: entrega, pagamento e resumo.",
      },
      { property: "og:title", content: "Checkout — Use D'lua" },
      { property: "og:description", content: "Finalize sua compra na Use D'lua." },
    ],
  }),
  component: CheckoutPage,
});

const STEPS = ["Entrega", "Pagamento", "Resumo"];
const CHECKOUT_DRAFT_KEY = "dlua-checkout-draft";
const inputCls =
  "w-full border border-border bg-card px-3 py-2.5 text-sm outline-none focus:border-gold";

const FIELDS: {
  key: keyof ShippingAddress;
  label: string;
  span?: boolean;
  optional?: boolean;
  type?: string;
}[] = [
  { key: "nome", label: "Nome completo", span: true },
  { key: "telefone", label: "Telefone", type: "tel" },
  { key: "rua", label: "Rua" },
  { key: "numero", label: "Número" },
  { key: "complemento", label: "Complemento", optional: true },
  { key: "bairro", label: "Bairro" },
];

/** Chave para não repetir o mesmo endereço na lista. */
function addressKey(a: ShippingAddress) {
  return [a.rua, a.numero, a.complemento ?? "", a.bairro].join("|").toLowerCase().trim();
}

const PAYMENTS: {
  key: PaymentMethod;
  image: string;
  hint: string;
}[] = [
  {
    key: "cartao",
    image:
      "https://res.cloudinary.com/cmehevck/image/upload/v1795761588/WhatsApp_Image_2026-11-27_at_03.33.5.jpg",
    hint: "",
  },
  {
    key: "pix",
    image:
      "https://res.cloudinary.com/cmehevck/image/upload/v1795761562/WhatsApp_Image_2026-11-27_at_03.36.259.jpg",
    hint: "",
  },
  {
    key: "entrega",
    image:
      "https://res.cloudinary.com/cmehevck/image/upload/v1795761562/WhatsApp_Image_2026-11-27_at_03.33.50.jpg",
    hint: "",
  },
];

const DELIVERY_OPTIONS: {
  key: DeliveryPaymentMethod;
  image: string;
  hint: string;
}[] = [
  {
    key: "cartao",
    image:
      "https://res.cloudinary.com/cmehevck/image/upload/v1795761588/WhatsApp_Image_2026-11-27_at_03.33.5.jpg",
    hint: "Crédito ou débito",
  },
  {
    key: "dinheiro",
    image:
      "https://res.cloudinary.com/cmehevck/image/upload/v1795762474/WhatsApp_Image_2026-11-27_at_03.53.53.jpg",
    hint: "Pague em espécie",
  },
  {
    key: "pix",
    image:
      "https://res.cloudinary.com/cmehevck/image/upload/v1795761562/WhatsApp_Image_2026-11-27_at_03.36.259.jpg",
    hint: "Pague na hora",
  },
];

/** Tela do "Pagar na entrega". O pedido só é criado quando o cliente clica em "Finalizar". */
function DeliveryPaymentScreen({
  total,
  onCreateOrder,
  onSuccess,
  onBack,
}: {
  total: number;
  onCreateOrder: () => Promise<Order>;
  onSuccess: () => void;
  onBack: () => void;
}) {
  const [choice, setChoice] = useState<DeliveryPaymentMethod | null>(null);
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState<Order | null>(null);
  // Guarda o pedido criado, para não duplicar se a tentativa falhar depois de criá-lo
  const orderRef = useRef<Order | null>(null);

  async function finish() {
    if (!choice) return;
    setBusy(true);
    try {
      const order = orderRef.current ?? (await onCreateOrder());
      orderRef.current = order;
      await setDeliveryPayment(order.id, choice);
      // Email de confirmacao, sem await para nao travar o fluxo
      fetch("/api/send-order-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      }).catch(() => undefined);
      setPlaced(order);
      // Esvazia a sacola e apaga o rascunho do checkout
      onSuccess();
    } catch {
      toast.error("Nao foi possivel finalizar o pedido. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  if (placed && choice) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-28 text-center">
        <p className="eyebrow">Pedido confirmado</p>
        <h1 className="mt-2 text-4xl">Recebemos seu pedido!</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Pagar na entrega: {DELIVERY_PAYMENT_LABELS[choice]} · {formatPrice(placed.total)}
        </p>
        <Link to="/" className="btn-gold mt-8">
          Voltar para a loja
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <h1 className="text-4xl">Escolha Forma de Pagamento:</h1>

      <div className="mt-10 border border-border bg-card p-6 sm:p-8">
        <h2 className="text-2xl">Pagamento na entrega</h2>
        <p className="mt-2 text-sm text-muted-foreground">Total a pagar: {formatPrice(total)}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {DELIVERY_OPTIONS.map(({ key, image, hint }) => (
            <button
              key={key}
              type="button"
              onClick={() => setChoice(key)}
              className={`flex flex-col items-center gap-3 border p-6 text-center transition ${
                choice === key ? "border-gold bg-secondary" : "border-border hover:border-gold"
              }`}
            >
              <img
                src={image}
                alt={DELIVERY_PAYMENT_LABELS[key]}
                className="h-24 w-24 object-contain"
                loading="lazy"
              />
              <span className="text-sm">{DELIVERY_PAYMENT_LABELS[key]}</span>
              <span className="text-xs text-muted-foreground">{hint}</span>
            </button>
          ))}
        </div>
        <div className="mt-8 flex gap-3">
          <button type="button" onClick={onBack} disabled={busy} className="btn-outline-ink">
            Voltar
          </button>
          <button
            disabled={!choice || busy}
            onClick={() => void finish()}
            className="btn-gold flex-1 sm:flex-none"
          >
            {busy ? "Salvando…" : "Finalizar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function CheckoutPage() {
  const { items, subtotal, discount, total, coupon, clear } = useCart();
  const totalComTaxa = total + SHIPPING_FEE;
  // Pega também o loading para não redirecionar antes do Firebase confirmar a sessão
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [addr, setAddr] = useState<ShippingAddress>({
    nome: "",
    telefone: "",
    rua: "",
    numero: "",
    complemento: "",
    bairro: "",
  });
  const [payment, setPayment] = useState<PaymentMethod | null>(null);
  const [busy, setBusy] = useState(false);
  const [deliveryStage, setDeliveryStage] = useState(false);
  const [restored, setRestored] = useState(false);

  // Recupera o que o cliente já digitou quando a página é recarregada
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
      if (saved) {
        const draft = JSON.parse(saved);
        if (draft.addr) setAddr(draft.addr);
        if (draft.payment) setPayment(draft.payment);
        if (typeof draft.step === "number") setStep(draft.step);
      }
    } catch {
      // dados antigos ou corrompidos: começa do zero
    }
    setRestored(true);
  }, []);

  // Salva a cada mudança (só depois de recuperar, para não apagar com valores vazios)
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify({ addr, payment, step }));
    } catch {
      // armazenamento indisponível: segue sem salvar
    }
  }, [restored, addr, payment, step]);

  // Ao sair do checkout (voltar ao carrinho, clicar no menu...), apaga os dados digitados.
  // Ao recarregar (F5 / Ctrl+Shift+R) esta limpeza não roda, então os dados ficam.
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (clearTimer.current) clearTimeout(clearTimer.current);
    return () => {
      clearTimer.current = setTimeout(() => {
        try {
          sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
        } catch {
          // sem acesso ao armazenamento: nada a limpar
        }
      }, 0);
    };
  }, []);

  // Redireciona para o login se o usuário não estiver autenticado.
  // O loading evita redirecionar enquanto o Firebase ainda está verificando a sessão.
  useEffect(() => {
    if (!loading && !user) {
      navigate({ to: "/conta" });
    }
  }, [user, loading, navigate]);

  // Endereços de compras anteriores. Só aparece algo se o cliente já fez algum pedido.
  const [savedAddresses, setSavedAddresses] = useState<ShippingAddress[]>([]);
  const [showSaved, setShowSaved] = useState(false);
  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    fetchOrdersByUser(uid)
      .then((orders) => {
        if (cancelled) return;
        const seen = new Set<string>();
        const list: ShippingAddress[] = [];
        for (const order of orders) {
          const a = order.enderecoEntrega;
          if (!a?.rua) continue;
          const key = addressKey(a);
          if (seen.has(key)) continue;
          seen.add(key);
          list.push(a);
        }
        setSavedAddresses(list.slice(0, 5));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [uid]);

  // Enquanto o Firebase verifica a sessão, não renderiza nada para evitar flash de conteúdo
  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-28 text-center text-sm text-muted-foreground">
        Carregando…
      </div>
    );
  }

  // Pagar na entrega: o pedido só é criado quando o cliente clica em "Finalizar"
  async function createDeliveryOrder() {
    const order = await createOrder({
      usuarioId: user?.uid ?? null,
      usuarioEmail: user?.email ?? null,
      itens: items,
      subtotal,
      desconto: discount,
      taxaEntrega: SHIPPING_FEE,
      total: totalComTaxa,
      cupom: coupon?.code ?? null,
      enderecoEntrega: addr,
      formaPagamento: "entrega",
    });
    await decrementStock(items).catch(() => undefined);
    return order;
  }

  // Depois de finalizar: esvazia a sacola e apaga o rascunho do checkout
  function finishDeliveryOrder() {
    clear();
    sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
  }

  if (deliveryStage) {
    return (
      <DeliveryPaymentScreen
        total={totalComTaxa}
        onCreateOrder={createDeliveryOrder}
        onSuccess={finishDeliveryOrder}
        onBack={() => setDeliveryStage(false)}
      />
    );
  }

  if (items.length === 0 && !busy) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-28 text-center">
        <h1 className="text-3xl">Sua sacola está vazia</h1>
        <Link to="/" className="btn-gold mt-8">
          Voltar para a loja
        </Link>
      </div>
    );
  }

  async function confirm() {
    if (!payment) return;

    // Pagar na entrega: só abre a tela de escolha; o pedido é criado no "Finalizar"
    if (payment === "entrega") {
      setDeliveryStage(true);
      return;
    }

    setBusy(true);
    try {
      // 1. Cria o pedido no Firestore com status pending
      const order = await createOrder({
        usuarioId: user?.uid ?? null,
        usuarioEmail: user?.email ?? null,
        itens: items,
        subtotal,
        desconto: discount,
        taxaEntrega: SHIPPING_FEE,
        total: totalComTaxa,
        cupom: coupon?.code ?? null,
        enderecoEntrega: addr,
        formaPagamento: payment,
      });

      // 2. Chama a Vercel Function para criar a preferencia no Mercado Pago
      const response = await fetch("/api/create-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itens: items,
          orderId: order.id,
        }),
      });

      // Só lê como JSON se a resposta for mesmo JSON (se a rota /api não existir,
      // o servidor devolve uma página HTML e o .json() quebrava)
      const isJson = response.headers.get("content-type")?.includes("application/json");
      const data = isJson ? await response.json().catch(() => null) : null;

      if (!response.ok || !data?.checkoutUrl) {
        throw new Error(
          data?.error ?? "Não foi possível iniciar o pagamento. Tente novamente em instantes.",
        );
      }

      const { checkoutUrl } = data;

      // 3. Limpa o carrinho antes de redirecionar
      await decrementStock(items).catch(() => undefined);
      clear();
      sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);

      // 4. Dispara o email de confirmacao, sem await para nao travar o fluxo
      fetch("/api/send-order-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      }).catch(() => undefined); // erro no email nao quebra o pedido

      // 5. Redireciona para o Mercado Pago
      window.location.href = checkoutUrl;
    } catch (err) {
      setBusy(false);
      toast.error(err instanceof Error ? err.message : "Nao foi possivel confirmar o pedido.");
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <p className="eyebrow">Checkout</p>
      <h1 className="mt-2 text-4xl">Finalizar compra</h1>

      <ol className="mt-8 flex items-center gap-3 text-xs uppercase tracking-[0.16em]">
        {STEPS.map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] ${
                i <= step
                  ? "border-gold bg-gold text-primary-foreground"
                  : "border-border text-muted-foreground"
              }`}
            >
              {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={i <= step ? "" : "text-muted-foreground"}>{s}</span>
            {i < STEPS.length - 1 && <span className="h-px flex-1 bg-border" />}
          </li>
        ))}
      </ol>

      <div className="mt-10 border border-border bg-card p-6 sm:p-8">
        {step === 0 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setStep(1);
            }}
          >
            <h2 className="text-2xl">Dados de entrega</h2>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <input
                  key={f.key}
                  type={f.type ?? "text"}
                  placeholder={f.label + (f.optional ? " (opcional)" : "")}
                  required={!f.optional}
                  value={addr[f.key] ?? ""}
                  onChange={(e) => setAddr({ ...addr, [f.key]: e.target.value })}
                  className={`${inputCls} ${f.span ? "sm:col-span-2" : ""}`}
                />
              ))}
            </div>

            {savedAddresses.length > 0 && (
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => setShowSaved((v) => !v)}
                  className="btn-outline-ink"
                >
                  {showSaved ? "Ocultar endereços" : "Meus endereços cadastrados"}
                </button>
                {showSaved && (
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {savedAddresses.map((a) => (
                      <li key={addressKey(a)}>
                        <button
                          type="button"
                          onClick={() => {
                            setAddr({
                              nome: a.nome ?? "",
                              telefone: a.telefone ?? "",
                              rua: a.rua ?? "",
                              numero: a.numero ?? "",
                              complemento: a.complemento ?? "",
                              bairro: a.bairro ?? "",
                            });
                            setShowSaved(false);
                          }}
                          className="w-full border border-border p-4 text-left text-sm transition hover:border-gold"
                        >
                          <span className="block">{a.nome}</span>
                          <span className="block text-muted-foreground">
                            {a.rua}, {a.numero} {a.complemento} — {a.bairro}
                          </span>
                          <span className="mt-2 block text-xs uppercase tracking-[0.16em] text-gold">
                            Usar este endereço
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="mt-8 flex gap-3">
              <button
                type="button"
                onClick={() =>
                  window.history.length > 1 ? router.history.back() : navigate({ to: "/" })
                }
                className="btn-outline-ink"
              >
                Voltar
              </button>
              <button type="submit" className="btn-gold flex-1 sm:flex-none">
                Continuar para pagamento
              </button>
            </div>
          </form>
        )}

        {step === 1 && (
          <div>
            <h2 className="text-2xl">Forma de pagamento</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {PAYMENTS.map(({ key, image, hint }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPayment(key)}
                  className={`flex min-h-10rem flex-col items-center justify-center gap-4 border p-6 text-center transition ${
                    payment === key ? "border-gold bg-secondary" : "border-border hover:border-gold"
                  }`}
                >
                  <img
                    src={image}
                    alt={PAYMENT_LABELS[key]}
                    className="h-24 w-24 object-contain"
                    loading="lazy"
                  />
                  <span className="text-sm">{PAYMENT_LABELS[key]}</span>
                  {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
                </button>
              ))}
            </div>
            <div className="mt-8 flex gap-3">
              <button onClick={() => setStep(0)} className="btn-outline-ink">
                Voltar
              </button>
              <button disabled={!payment} onClick={() => setStep(2)} className="btn-gold">
                Revisar pedido
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 className="text-2xl">Resumo do pedido</h2>
            <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div className="bg-secondary p-4">
                <p className="eyebrow">Entrega</p>
                <p className="mt-2">{addr.nome}</p>
                <p className="text-muted-foreground">
                  {addr.rua}, {addr.numero} {addr.complemento} — {addr.bairro}
                </p>
              </div>
              <div className="bg-secondary p-4">
                <p className="eyebrow">Pagamento</p>
                <p className="mt-2">{payment && PAYMENT_LABELS[payment]}</p>
              </div>
            </div>
            <div className="mt-6">
              <OrderSummary
                items={items}
                subtotal={subtotal}
                discount={discount}
                shipping={SHIPPING_FEE}
                total={totalComTaxa}
              />
            </div>
            <div className="mt-8 flex gap-3">
              <button onClick={() => setStep(1)} className="btn-outline-ink" disabled={busy}>
                Voltar
              </button>
              <button onClick={() => void confirm()} className="btn-gold flex-1" disabled={busy}>
                {busy ? "Confirmando…" : "Confirmar pedido"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
