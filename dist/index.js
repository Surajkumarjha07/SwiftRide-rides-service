// src/index.ts
import express from "express";
import dotenv from "dotenv";

// src/kafka/kafkaClient.ts
import { Kafka, logLevel } from "kafkajs";
var kafka = new Kafka({
  clientId: "ride-service",
  brokers: [process.env.KAFKA_BROKER || "localhost:9092"],
  connectionTimeout: 1e4,
  requestTimeout: 3e4,
  retry: {
    initialRetryTime: 2e3,
    retries: 10
  },
  logLevel: logLevel.ERROR
});
var kafkaClient_default = kafka;

// src/kafka/consumerInIt.ts
var rideCancelledConsumer = kafkaClient_default.consumer({ groupId: "ride-cancelled-group-ride" });
var payment_settled_consumer = kafkaClient_default.consumer({ groupId: "payment-settled-group" });
async function consumerInit() {
  await Promise.all([
    rideCancelledConsumer.connect(),
    payment_settled_consumer.connect()
  ]);
}

// src/config/database.ts
import { PrismaClient } from "@prisma/client";
var prisma = new PrismaClient();
var database_default = prisma;

// src/kafka/handlers/paymenSettled.handler.ts
import { paymentStatus, rideStatus } from "@prisma/client";
async function paymentSettledHandler({ message }) {
  try {
    const { rideId } = JSON.parse(message.value.toString());
    await database_default.rides.update({
      where: {
        rideId
      },
      data: {
        status: rideStatus.completed,
        payment_status: paymentStatus.success
      }
    });
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Error in payment-settled handler: ${error.message}`);
    }
  }
}
var paymenSettled_handler_default = paymentSettledHandler;

// src/kafka/consumers/paymentSettled.consumer.ts
async function paymentSettled() {
  try {
    await payment_settled_consumer.subscribe({ topic: "payment-settled", fromBeginning: true });
    await payment_settled_consumer.run({
      eachMessage: paymenSettled_handler_default
    });
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Error in payment-settled consumer: ${error.message}`);
    }
  }
}
var paymentSettled_consumer_default = paymentSettled;

// src/kafka/handlers/rideCancelled.handler.ts
import { rideStatus as rideStatus2 } from "@prisma/client";
async function rideCancelledHandler({ message }) {
  try {
    const { rideData } = JSON.parse(message.value.toString());
    const rideId = rideData?.rideId;
    if (!rideId) {
      console.error("ride-cancelled message skipped: rideId is missing");
      return;
    }
    await database_default.rides.updateMany({
      where: {
        rideId,
        status: {
          in: [rideStatus2.pending, rideStatus2.assigned]
        }
      },
      data: {
        status: rideStatus2.cancelled
      }
    });
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Error in ride cancellation handler! ${error.message}`);
    }
  }
}
var rideCancelled_handler_default = rideCancelledHandler;

// src/kafka/consumers/rideCancelled.consumer.ts
async function rideCancelled() {
  try {
    await rideCancelledConsumer.subscribe({ topic: "ride-cancelled", fromBeginning: true });
    await rideCancelledConsumer.run({
      eachMessage: rideCancelled_handler_default
    });
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Error in ride cancellation consumer! ${error.message}`);
    }
  }
}
var rideCancelled_consumer_default = rideCancelled;

// src/kafka/kafkaAdmin.ts
async function kafkaInit() {
  const admin = kafkaClient_default.admin();
  console.log("Admin connecting...");
  await admin.connect();
  console.log("Admin connected...");
  const topics = ["payment-settled", "ride-cancelled"];
  const existingTopics = await admin.listTopics();
  const topicsToCreate = topics.filter((t) => !existingTopics.includes(t));
  if (topicsToCreate.length > 0) {
    await admin.createTopics({
      waitForLeaders: true,
      topics: topicsToCreate.map((t) => ({ topic: t, numPartitions: 1 }))
    });
  }
  console.log("Topics created!");
  await admin.disconnect();
}
var kafkaAdmin_default = kafkaInit;

// src/kafka/producerInIt.ts
import { Partitioners } from "kafkajs";
var producer = kafkaClient_default.producer({
  createPartitioner: Partitioners.LegacyPartitioner,
  // fail quickly, as requests wait for the send
  retry: { initialRetryTime: 300, retries: 3 }
});
var producerInit = async () => {
  await producer.connect();
};

// src/kafka/index.kafka.ts
var MAX_RETRIES = 5;
var RETRY_DELAY = 5e3;
var startKafka = async () => {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await kafkaAdmin_default();
      console.log("Consumer initialization...");
      await consumerInit();
      console.log("Consumer initialized...");
      console.log("Producer initialization...");
      await producerInit();
      console.log("Producer initialized");
      await rideCancelled_consumer_default();
      await paymentSettled_consumer_default();
      console.log("Kafka initialized successfully.");
      return;
    } catch (error) {
      console.error(
        `Kafka initialization failed (${attempt}/${MAX_RETRIES})`,
        error
      );
      if (attempt === MAX_RETRIES) {
        console.error("Maximum retry attempts reached.");
        throw error;
      }
      console.log(`Retrying in ${RETRY_DELAY / 1e3} seconds...`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
    }
  }
};
var index_kafka_default = startKafka;

// src/routes/internal.routes.ts
import { Router } from "express";

// src/controllers/createRide.controller.ts
import { rideStatus as rideStatus3 } from "@prisma/client";

// src/utils/internalPost.ts
var ServiceError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
async function internalPost(url, body, timeoutMs = 1e4) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    console.log(`${url} unreachable: `, error.message);
    throw new ServiceError(503, "Service is unavailable, try again!");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.log(`${url} failed with ${response.status}: ${data.message}`);
    const clientError = response.status >= 400 && response.status < 500;
    throw new ServiceError(clientError ? response.status : 502, clientError && data.message ? data.message : "Something went wrong, try again!");
  }
  return data;
}
var internalPost_default = internalPost;

// src/utils/rideServiceUrls.ts
function captainServiceUrl(path) {
  const host = process.env.CAPTAIN_SERVICE_HOST || "localhost";
  const port = process.env.CAPTAIN_SERVICE_PORT || "4002";
  return `http://${host}:${port}${path}`;
}

// src/controllers/createRide.controller.ts
async function handleCreateRide(req, res) {
  try {
    const { rideData } = req.body ?? {};
    if (!rideData?.rideId || !rideData?.userId) {
      res.status(400).json({
        message: "ride data is missing!"
      });
      return;
    }
    const ride = {
      fare: Math.round(Number(rideData.fare)),
      status: rideStatus3.pending,
      destination: rideData.destination,
      destination_latitude: Number(rideData.destination_latitude),
      destination_longitude: Number(rideData.destination_longitude),
      pickUpLocation: rideData.pickUpLocation,
      pickUpLocation_latitude: Number(rideData.pickUpLocation_latitude),
      pickUpLocation_longitude: Number(rideData.pickUpLocation_longitude),
      rideId: rideData.rideId,
      userId: rideData.userId,
      vehicle: rideData.vehicle
    };
    if (!await claimRide(ride)) {
      res.status(409).json({
        message: "ride already requested!"
      });
      return;
    }
    let captainsFound;
    try {
      ({ captainsFound } = await internalPost_default(captainServiceUrl("/internal/find-captains"), { rideData }));
    } catch (error) {
      await markUnassigned(rideData.rideId);
      throw error;
    }
    if (captainsFound === 0) {
      await markUnassigned(rideData.rideId);
    }
    res.status(200).json({ captainsFound });
  } catch (error) {
    console.log("error in creating ride: ", error.message);
    const status = error instanceof ServiceError ? error.status : 500;
    res.status(status).json({
      message: "Could not request the ride!"
    });
  }
}
async function claimRide(ride) {
  try {
    await database_default.rides.create({ data: ride });
    return true;
  } catch (error) {
    if (error.code !== "P2002") throw error;
  }
  const { count } = await database_default.rides.updateMany({
    where: { rideId: ride.rideId, userId: ride.userId, status: rideStatus3.unassigned },
    data: ride
  });
  return count > 0;
}
async function markUnassigned(rideId) {
  await database_default.rides.updateMany({
    where: { rideId, status: rideStatus3.pending },
    data: { status: rideStatus3.unassigned }
  });
}
var createRide_controller_default = handleCreateRide;

// src/controllers/acceptRide.controller.ts
import { rideStatus as rideStatus4 } from "@prisma/client";

// src/kafka/producers/producerTemplate.ts
async function sendProducerMessage(topic, value) {
  try {
    await producer.send({
      topic,
      messages: [{ value: JSON.stringify(value) }]
    });
    console.log(`${topic} sent`);
  } catch (error) {
    console.log(`error in sending ${topic}: ${error}`);
    throw new Error("Could not send the event, try again!");
  }
}
var producerTemplate_default = sendProducerMessage;

// src/controllers/acceptRide.controller.ts
async function handleAcceptRide(req, res) {
  try {
    const { captainId, rideData } = req.body ?? {};
    const rideId = rideData?.rideId;
    if (!captainId || !rideId) {
      res.status(400).json({
        message: "captainId or rideId is missing!"
      });
      return;
    }
    const { count } = await database_default.rides.updateMany({
      where: { rideId, status: rideStatus4.pending },
      data: {
        captainId,
        status: rideStatus4.assigned,
        vehicle: rideData.vehicle,
        vehicle_number: rideData.vehicle_number
      }
    });
    const repeated = count === 0 && await database_default.rides.count({
      where: { rideId, captainId, status: rideStatus4.assigned }
    }) > 0;
    if (count === 0 && !repeated) {
      res.status(409).json({
        message: "ride is no longer available!"
      });
      return;
    }
    try {
      await producerTemplate_default("ride-confirmed", { captainId, rideData });
    } catch (error) {
      await database_default.rides.updateMany({
        where: { rideId, captainId, status: rideStatus4.assigned },
        data: { captainId: null, status: rideStatus4.pending }
      });
      throw error;
    }
    res.status(200).json({
      message: "ride assigned!"
    });
  } catch (error) {
    console.log("error in accepting ride: ", error.message);
    res.status(500).json({
      message: "Could not accept the ride!"
    });
  }
}
var acceptRide_controller_default = handleAcceptRide;

// src/controllers/unassignRide.controller.ts
import { rideStatus as rideStatus5 } from "@prisma/client";
async function handleUnassignRide(req, res) {
  try {
    const { rideId } = req.body ?? {};
    if (!rideId) {
      res.status(400).json({
        message: "rideId is missing!"
      });
      return;
    }
    const { count } = await database_default.rides.updateMany({
      where: { rideId, status: rideStatus5.pending },
      data: { status: rideStatus5.unassigned }
    });
    res.status(200).json({ unassigned: count > 0 });
  } catch (error) {
    console.log("error in unassigning ride: ", error.message);
    res.status(500).json({
      message: "Could not update the ride!"
    });
  }
}
var unassignRide_controller_default = handleUnassignRide;

// src/controllers/paymentDetails.controller.ts
import { paymentStatus as paymentStatus2, rideStatus as rideStatus6 } from "@prisma/client";
async function handlePaymentDetails(req, res) {
  try {
    const { rideId, userId } = req.body ?? {};
    if (!rideId || !userId) {
      res.status(400).json({
        message: "rideId or userId is missing!"
      });
      return;
    }
    const ride = await database_default.rides.findUnique({ where: { rideId } });
    if (!ride || ride.userId !== userId) {
      res.status(404).json({
        message: "ride not found!"
      });
      return;
    }
    if (ride.status !== rideStatus6.assigned || ride.payment_status === paymentStatus2.success || !ride.captainId || !ride.fare) {
      res.status(409).json({
        message: "this ride cannot be paid for!"
      });
      return;
    }
    res.status(200).json({ fare: ride.fare, captainId: ride.captainId });
  } catch (error) {
    console.log("error in fetching payment details: ", error.message);
    res.status(500).json({
      message: "Could not fetch the ride!"
    });
  }
}
var paymentDetails_controller_default = handlePaymentDetails;

// src/controllers/completeRide.controller.ts
import { paymentStatus as paymentStatus3, rideStatus as rideStatus7 } from "@prisma/client";
async function handleCompleteRide(req, res) {
  try {
    const { rideId, captainId } = req.body ?? {};
    if (!rideId || !captainId) {
      res.status(400).json({
        message: "rideId or captainId is missing!"
      });
      return;
    }
    const ride = await database_default.rides.findUnique({ where: { rideId } });
    if (!ride || ride.captainId !== captainId) {
      res.status(403).json({
        message: "this ride is not assigned to you!"
      });
      return;
    }
    const paid = ride.payment_status === paymentStatus3.success;
    if (ride.status !== rideStatus7.assigned && !paid) {
      res.status(409).json({
        message: "this ride cannot be completed!"
      });
      return;
    }
    res.status(200).json({ paid, rideData: ride });
  } catch (error) {
    console.log("error in completing ride: ", error.message);
    res.status(500).json({
      message: "Could not complete the ride!"
    });
  }
}
var completeRide_controller_default = handleCompleteRide;

// src/routes/internal.routes.ts
var router = Router();
router.post("/rides", createRide_controller_default);
router.post("/rides/accept", acceptRide_controller_default);
router.post("/rides/unassign", unassignRide_controller_default);
router.post("/rides/payment-details", paymentDetails_controller_default);
router.post("/rides/complete", completeRide_controller_default);
var internal_routes_default = router;

// src/index.ts
dotenv.config();
var app = express();
app.use(express.json());
app.get("/", (req, res) => {
  res.send("Hello! Suraj, I am ride-service");
});
app.use("/internal", internal_routes_default);
await index_kafka_default();
app.listen(Number(process.env.RIDE_SERVICE_PORT) || 4003, "0.0.0.0", () => {
  console.log("Ride service is running!");
});
