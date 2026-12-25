import { EachMessagePayload } from "kafkajs";
import prisma from "../../config/database.js";
import { rideStatus } from "@prisma/client";

async function rideCancelledHandler({ message }: EachMessagePayload) {
    try {
        const { rideData } = JSON.parse(message.value!.toString());
        const rideId = rideData?.rideId;

        // Prisma ignores undefined filters, so without a rideId this would cancel every active ride
        if (!rideId) {
            console.error("ride-cancelled message skipped: rideId is missing");
            return;
        }

        await prisma.rides.updateMany({
            where: {
                rideId: rideId,
                status: {
                    in: [rideStatus.pending, rideStatus.assigned]
                }
            },
            data: {
                status: rideStatus.cancelled
            }
        });

    } catch (error) {
        if (error instanceof Error) {
            throw new Error(`Error in ride cancellation handler! ${error.message}`);
        }
    }
}

export default rideCancelledHandler;