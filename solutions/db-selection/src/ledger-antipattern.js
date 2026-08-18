'use strict';

/**
 * Failure class: using a document store as a ledger.
 * Two collections updated without one commit → crash leaves invoice paid and no ledger row
 * (or the reverse). Postgres transfer is one transaction.
 */
function createMongoishLedger() {
  const invoices = new Map();
  const ledger = new Map();
  return {
    invoices,
    ledger,
    seedInvoice(id, cents) {
      invoices.set(id, { id, openCents: cents });
    },
    /** Not a real Mongo driver — models the two-round-trip anti-pattern. */
    async captureWithoutTxn(invoiceId, cents, { crashAfterInvoice } = {}) {
      const inv = invoices.get(invoiceId);
      if (!inv || inv.openCents < cents) throw new Error('insufficient');
      inv.openCents -= cents;
      if (crashAfterInvoice) throw new Error('crash_after_invoice');
      const lid = `${invoiceId}-${ledger.size}`;
      ledger.set(lid, { invoiceId, cents });
      return lid;
    },
  };
}

function createPgLedger() {
  const invoices = new Map();
  const ledger = [];
  return {
    invoices,
    ledger,
    seedInvoice(id, cents) {
      invoices.set(id, { id, openCents: cents });
    },
    async captureInTxn(invoiceId, cents, { crash } = {}) {
      const snapInv = new Map([...invoices.entries()].map(([k, v]) => [k, { ...v }]));
      const snapLed = ledger.map((row) => ({ ...row }));
      try {
        const inv = invoices.get(invoiceId);
        if (!inv || inv.openCents < cents) throw new Error('insufficient');
        inv.openCents -= cents;
        ledger.push({ invoiceId, cents });
        if (crash) throw new Error('crash_in_txn');
      } catch (e) {
        invoices.clear();
        for (const [k, v] of snapInv) invoices.set(k, { ...v });
        ledger.length = 0;
        ledger.push(...snapLed);
        throw e;
      }
    },
  };
}

module.exports = { createMongoishLedger, createPgLedger };
