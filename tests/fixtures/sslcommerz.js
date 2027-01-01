// Answers with the fields that SSLCommerz documents for API v4, read on 2027-01-01 at
// https://developer.sslcommerz.com/docs and /doc/v4/order-query.html. All values are made up.
// This is the documented shape, not a recorded answer: the sandbox still has to confirm it.
export const SHOP = 'shop';
const EMPTY = { value_a: '', value_b: '', value_c: '', value_d: '', card_no: '', card_issuer: '', card_brand: 'MOBILEBANKING', card_issuer_country: 'Bangladesh', card_issuer_country_code: 'BD', emi_instalment: '0', emi_amount: '0.00', emi_description: '', emi_issuer: '', base_fair: '0.00' };
export const payment = (over = {}) => ({
  ...EMPTY, status: 'VALID', validated_on: '2027-01-02 12:00:05', tran_date: '2027-01-02 12:00:00', tran_id: 'UC1', val_id: 'VAL1', amount: '700.50', store_amount: '683.19', bank_tran_id: 'BANK1',
  card_type: 'BKASH-BKash', bank_gw: 'BKash', currency: 'BDT', currency_type: 'BDT', currency_amount: '700.50', currency_rate: '1.0000', risk_title: 'Safe', risk_level: '0', gw_version: '3.00', error: '', ...over,
});
export const validation = (over) => ({ ...payment(over), APIConnect: 'DONE' });
export const transactions = (...element) => ({ APIConnect: 'DONE', no_of_trans_found: element.length, element });
// The documentation's own example of a search by tran_id: four paid, one failed, one of them risky
export const severalPaid = () => transactions(
  payment({ status: 'VALIDATED' }), payment({ status: 'VALIDATED', val_id: 'VAL2', bank_tran_id: 'BANK2', risk_title: 'Not Safe', risk_level: '1' }), payment({ status: 'VALIDATED', val_id: 'VAL3', bank_tran_id: 'BANK3' }),
  payment({ status: 'FAILED', val_id: '', validated_on: '', store_amount: '', bank_tran_id: 'BANK4', error: 'system error' }), payment({ status: 'VALIDATED', val_id: 'VAL5', bank_tran_id: 'BANK5' }));
export const refundRequested = (over = {}) => ({ APIConnect: 'DONE', bank_tran_id: 'BANK1', trans_id: 'UC1', refund_ref_id: 'REF1', status: 'success', errorReason: '', ...over });
export const refundStatus = (over = {}) => ({ APIConnect: 'DONE', bank_tran_id: 'BANK1', tran_id: 'UC1', initiated_on: '2027-01-03 10:00:00', refunded_on: '2027-01-05 10:00:00', status: 'refunded', refund_ref_id: 'REF1', ...over });
// The same refund as our own records know it
export const ORDER = { bank_tran_id: 'BANK1', tran_id: 'UC1', refund_trans_id: 'RF1', amount: '700.50' };
