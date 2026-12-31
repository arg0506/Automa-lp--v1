import { parseUnits } from "../money";
import {
  decimalUsdToMicroUsd,
  formatMicroUsd,
  getUsdOracleSnapshot,
  tokenRawToMicroUsdCeil,
} from "./oracle";
import { getChainConfig, resolveChainAsset } from "./registry";

export interface BudgetCheckStep {
  step: number;
  name: string;
  status: "pass" | "fail";
  detail: string;
}

export interface CrossChainBudgetInput {
  chainId: string;
  assetIdOrSymbol: string;
  amountDecimal: string;
  maxPerTxUsd: string;
  dailyBudgetUsd: string;
  spent24hUsd?: string;
}

export interface CrossChainBudgetResult {
  allowed: boolean;
  failClosed: boolean;
  chainId: string;
  assetId: string | null;
  symbol: string | null;
  amountRaw: string | null;
  amountUsdMicro: string | null;
  amountUsdFormatted: string | null;
  maxPerTxUsdFormatted: string | null;
  dailyRemainingUsdFormatted: string | null;
  oracleSource: string;
  oracleAgeSeconds: number | null;
  reason: string;
  steps: BudgetCheckStep[];
}

/**
 * Evaluates a cross-chain payment amount against USD caps using exact BigInt micro-USD math.
 * Always fails closed if the chain/asset isn't pinned, decimals overflow, or the USD oracle is stale/down.
 */
export async function evaluateCrossChainUsdBudget(
  input: CrossChainBudgetInput,
): Promise<CrossChainBudgetResult> {
  const steps: BudgetCheckStep[] = [];
  const chain = getChainConfig(input.chainId);
  const asset = chain ? resolveChainAsset(chain, input.assetIdOrSymbol) : undefined;

  if (!chain || !asset) {
    steps.push({
      step: 1,
      name: "Chain & pinned asset",
      status: "fail",
      detail: !chain
        ? `Unsupported chain "${input.chainId}".`
        : `Asset "${input.assetIdOrSymbol}" is not pinned on ${chain.name}.`,
    });
    return {
      allowed: false,
      failClosed: true,
      chainId: input.chainId,
      assetId: null,
      symbol: null,
      amountRaw: null,
      amountUsdMicro: null,
      amountUsdFormatted: null,
      maxPerTxUsdFormatted: null,
      dailyRemainingUsdFormatted: null,
      oracleSource: "coingecko",
      oracleAgeSeconds: null,
      reason: steps[0].detail,
      steps,
    };
  }

  steps.push({
    step: 1,
    name: "Chain & pinned asset",
    status: "pass",
    detail: asset.contractAddress
      ? `${chain.chainId} · ${asset.symbol} pinned to ${asset.contractAddress}`
      : `${chain.chainId} · native ${asset.symbol} (${asset.decimals} dec)`,
  });

  const amountRaw = parseUnits(input.amountDecimal, asset.decimals);
  const maxPerTxMicro = decimalUsdToMicroUsd(input.maxPerTxUsd);
  const dailyBudgetMicro = decimalUsdToMicroUsd(input.dailyBudgetUsd);
  const spent24hMicro = decimalUsdToMicroUsd(input.spent24hUsd ?? "0");

  if (
    amountRaw === null ||
    amountRaw <= BigInt(0) ||
    maxPerTxMicro === null ||
    maxPerTxMicro <= BigInt(0) ||
    dailyBudgetMicro === null ||
    dailyBudgetMicro <= BigInt(0) ||
    spent24hMicro === null
  ) {
    const step2 = {
      step: 2,
      name: "Decimal bounds valid",
      status: "fail" as const,
      detail: `Invalid numeric amount or non-positive cap (asset allows ${asset.decimals} decimals; USD caps must be > 0 with max 6 decimals).`,
    };
    steps.push(step2);
    return {
      allowed: false,
      failClosed: true,
      chainId: chain.chainId,
      assetId: asset.assetId,
      symbol: asset.symbol,
      amountRaw: amountRaw !== null ? amountRaw.toString() : null,
      amountUsdMicro: null,
      amountUsdFormatted: null,
      maxPerTxUsdFormatted: maxPerTxMicro !== null ? formatMicroUsd(maxPerTxMicro) : null,
      dailyRemainingUsdFormatted: null,
      oracleSource: "coingecko",
      oracleAgeSeconds: null,
      reason: step2.detail,
      steps,
    };
  }

  steps.push({
    step: 2,
    name: "Decimal bounds valid",
    status: "pass",
    detail: `Parsed ${input.amountDecimal} ${asset.symbol} = ${amountRaw.toString()} raw units.`,
  });

  const oracle = await getUsdOracleSnapshot();
  const pricePoint = oracle.prices[asset.symbol];

  if (!oracle.ok || !pricePoint || pricePoint.stale) {
    const detail = !pricePoint
      ? `No live USD price available for ${asset.symbol} — failing closed.`
      : `Price for ${asset.symbol} is stale (${pricePoint.ageSeconds}s > ${oracle.maxAgeSeconds}s) — failing closed.`;
    steps.push({
      step: 3,
      name: "Oracle freshness (fail-closed)",
      status: "fail",
      detail,
    });
    return {
      allowed: false,
      failClosed: true,
      chainId: chain.chainId,
      assetId: asset.assetId,
      symbol: asset.symbol,
      amountRaw: amountRaw.toString(),
      amountUsdMicro: null,
      amountUsdFormatted: null,
      maxPerTxUsdFormatted: formatMicroUsd(maxPerTxMicro),
      dailyRemainingUsdFormatted: formatMicroUsd(
        dailyBudgetMicro > spent24hMicro ? dailyBudgetMicro - spent24hMicro : BigInt(0),
      ),
      oracleSource: oracle.source,
      oracleAgeSeconds: pricePoint?.ageSeconds ?? null,
      reason: detail,
      steps,
    };
  }

  steps.push({
    step: 3,
    name: "Oracle freshness (fail-closed)",
    status: "pass",
    detail: `${asset.symbol} = ${pricePoint.priceUsdFormatted} (${pricePoint.ageSeconds}s old via ${oracle.source}).`,
  });

  const amountUsdMicro = tokenRawToMicroUsdCeil(
    amountRaw,
    asset.decimals,
    BigInt(pricePoint.priceMicroUsd),
  );
  const remainingMicro =
    dailyBudgetMicro > spent24hMicro ? dailyBudgetMicro - spent24hMicro : BigInt(0);

  const perTxOk = amountUsdMicro <= maxPerTxMicro;
  const perTxStep: BudgetCheckStep = {
    step: 4,
    name: "Within per-tx USD cap",
    status: perTxOk ? "pass" : "fail",
    detail: perTxOk
      ? `${formatMicroUsd(amountUsdMicro)} <= ${formatMicroUsd(maxPerTxMicro)} cap.`
      : `${formatMicroUsd(amountUsdMicro)} exceeds ${formatMicroUsd(maxPerTxMicro)} per-tx cap.`,
  };
  steps.push(perTxStep);

  const dailyOk = amountUsdMicro <= remainingMicro;
  const dailyStep: BudgetCheckStep = {
    step: 5,
    name: "Within 24h cross-chain USD budget",
    status: dailyOk ? "pass" : "fail",
    detail: dailyOk
      ? `${formatMicroUsd(amountUsdMicro)} fits within ${formatMicroUsd(remainingMicro)} remaining.`
      : `${formatMicroUsd(amountUsdMicro)} exceeds ${formatMicroUsd(remainingMicro)} remaining today.`,
  };
  steps.push(dailyStep);

  const allowed = perTxOk && dailyOk;
  return {
    allowed,
    failClosed: !allowed,
    chainId: chain.chainId,
    assetId: asset.assetId,
    symbol: asset.symbol,
    amountRaw: amountRaw.toString(),
    amountUsdMicro: amountUsdMicro.toString(),
    amountUsdFormatted: formatMicroUsd(amountUsdMicro),
    maxPerTxUsdFormatted: formatMicroUsd(maxPerTxMicro),
    dailyRemainingUsdFormatted: formatMicroUsd(remainingMicro),
    oracleSource: oracle.source,
    oracleAgeSeconds: pricePoint.ageSeconds,
    reason: allowed
      ? `Approved: ${formatMicroUsd(amountUsdMicro)} is within both per-tx and 24h USD limits.`
      : !perTxOk
        ? perTxStep.detail
        : dailyStep.detail,
    steps,
  };
}
