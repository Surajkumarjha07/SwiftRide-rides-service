import { Partitioners } from "kafkajs";
import kafka from "./kafkaClient.js";

const producer = kafka.producer({
    createPartitioner: Partitioners.LegacyPartitioner,
    // fail quickly, as requests wait for the send
    retry: { initialRetryTime: 300, retries: 3 }
});

const producerInit = async () => {
    await producer.connect();
}

export { producerInit, producer };