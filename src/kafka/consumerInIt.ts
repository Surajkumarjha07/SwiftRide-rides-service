import kafka from "./kafkaClient.js";

const rideCancelledConsumer = kafka.consumer({ groupId: "ride-cancelled-group-ride" });
const payment_settled_consumer = kafka.consumer({ groupId: "payment-settled-group" });

async function consumerInit() {
    await Promise.all([
        rideCancelledConsumer.connect(),
        payment_settled_consumer.connect()
    ])
}

export { consumerInit, rideCancelledConsumer, payment_settled_consumer };