import { producer } from "../producerInIt.js";

async function sendProducerMessage(topic: string, value: {}) {    
    try {        
        await producer.send({
            topic,
            messages: [{ value: JSON.stringify(value) }]
        })

        console.log(`${topic} sent`);
        
    } catch (error) {
        console.log(`error in sending ${topic}: ${error}`);
        // the caller must know, so it does not report success for an event nobody will get
        throw new Error("Could not send the event, try again!");
    }
}

export default sendProducerMessage;