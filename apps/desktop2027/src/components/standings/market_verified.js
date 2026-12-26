// Market with league data: where the screen finds each section. Bids and offers start through startAction (kit/act.js); nothing here can send.
import {MyBids} from '../market/bid_page.js';
export {RELEASE_DAYS,FREE_AGENT_VIEWS,recentReleases,freeAgentView,FreeAgents as VerifiedMarket} from '../market/free_agents.js';
export {MarketSummary} from '../market/strip.js';
export const MarketBids=(snapshot,franchiseId)=>MyBids(snapshot,franchiseId);
export {MarketTrades} from '../market/trades.js';
export {marketResults} from '../../data/market_results.js';
export {MarketResults} from '../market/results.js';
