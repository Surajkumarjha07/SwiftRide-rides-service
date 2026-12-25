import express, { Request, Response } from "express";
import dotenv from "dotenv";
import startKafka from "./kafka/index.kafka.js";
import internalRoutes from "./routes/internal.routes.js";

dotenv.config();

const app = express();
app.use(express.json());

app.get("/", (req: Request, res: Response) => {
    res.send("Hello! Suraj, I am ride-service");
})

app.use("/internal", internalRoutes);

// kafka setup
await startKafka();

app.listen(Number(process.env.RIDE_SERVICE_PORT) || 4003, "0.0.0.0", () => {
    console.log("Ride service is running!");
})