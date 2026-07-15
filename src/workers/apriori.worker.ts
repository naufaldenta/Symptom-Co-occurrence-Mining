import { expose } from "comlink";
import { apriori, type AprioriParams, type Transaction } from "@/lib/apriori";

const api = {
  run(transactions: Transaction[], params: AprioriParams) {
    return apriori(transactions, params);
  },
};

export type AprioriWorkerApi = typeof api;

expose(api);
