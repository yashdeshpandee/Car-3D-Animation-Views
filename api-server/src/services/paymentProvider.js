/**
 * Demo payments: approves without moving any money and never asks for card or
 * bank details.
 *
 * To take real payments, replace this with a gateway client that has the same
 * shape. Create the order here on the server, let the gateway's own checkout
 * collect card or UPI details, and only return `approved: true` after checking
 * the gateway's signature with your secret key.
 */
export function createDemoProvider() {
  return {
    demo: true,
    async charge({ simulateDecline }) {
      return simulateDecline ? { approved: false, reason: 'The demo payment was declined, as you asked. Nothing was charged.' } : { approved: true };
    },
  };
}
