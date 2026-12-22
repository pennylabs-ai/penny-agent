/** Stands in for the bank's own systems, which are somewhere else, so all of it is async. Nothing in here knows about Penny. */

export interface Customer {
  readonly id: string;
  readonly name: string;
  readonly born: string;
  readonly digits: string;
}

export class Bank {
  readonly customers: readonly Customer[] = [{ id: "c1", name: "Kim Berg", born: "1988-11-20", digits: "7731" }];
  readonly payees = [
    { id: "p1", customer: "c1", name: "Rosa Diaz (landlord)" },
    { id: "p2", customer: "c1", name: "City Gym" },
  ];
  readonly cards = [
    { id: "k1", customer: "c1", kind: "debit card", digits: "7731", frozen: false },
    { id: "k2", customer: "c1", kind: "credit card", digits: "2009", frozen: false },
  ];
  readonly balances = new Map([["c1", 1850]]);
  readonly transfers: { from: string; to: string; amount: number; key: string }[] = [];
  readonly visitors: string[] = [];

  async identify(digits: string, born: string): Promise<Customer | undefined> {
    return this.customers.find((c) => c.digits === digits.replaceAll(/\D/g, "") && c.born === born);
  }

  async recordVisit(customer: string): Promise<void> {
    this.visitors.push(customer);
  }

  async balance(customer: string): Promise<number> {
    return this.balances.get(customer) ?? 0;
  }

  async payeesOf(customer: string) {
    return this.payees.filter((p) => p.customer === customer);
  }

  async transfer(from: string, to: string, amount: number, key: string): Promise<void> {
    if (this.transfers.some((t) => t.key === key)) return; // The same request once more is not another transfer.
    this.transfers.push({ from, to, amount, key });
    this.balances.set(from, (this.balances.get(from) ?? 0) - amount);
  }

  async activeCards(customer: string) {
    return this.cards.filter((c) => c.customer === customer && !c.frozen);
  }

  async freeze(id: string): Promise<void> {
    this.cards.find((card) => card.id === id)!.frozen = true;
  }
}
